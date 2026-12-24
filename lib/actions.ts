import { randomBytes, createHash } from "node:crypto"
import nodemailer from "nodemailer"
import { z } from "zod"
import type { User } from "@prisma/client"
import { db } from "./db"
import { audit, localPreview, Problem, rateLimit, verifyPassword, hashPassword, signIn } from "./auth"
import { destination, normalize, proof } from "./network"
import { checkSite, minimumUnverifiedInterval } from "./monitor"
import { assist } from "./assistant"

const id = z.string().min(1).max(60)
const text = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[^\x00-\x1f]+$/)
const basic = z.object({ id })
export const credentials = z.object({
  email: z.email().max(254).toLowerCase(),
  password: z.string().min(10, "Use at least 10 characters.").max(128),
})
const siteInput = z.object({
  id: id.optional(),
  name: text,
  project: text,
  url: z.string().max(1024),
  interval: z
    .number()
    .int()
    .refine((n) => [60, 300, 900, 1800, 3600].includes(n), "Unsupported interval"),
  threshold: z.number().int().min(100).max(30000),
  authorized: z.literal(true),
})
export async function action(user: User, kind: string, raw: unknown) {
  const userId = user.id
  const ownSite = async (siteId: string) => {
    const site = await db.site.findFirst({ where: { id: siteId, userId } })
    if (!site) throw new Problem("Website not found.", 404)
    return site
  }
  const log = (s: string) => audit(userId, s)
  if (kind === "site") {
    const { id: siteId, url, authorized, ...config } = siteInput.parse(raw)
    const old = siteId ? await ownSite(siteId) : undefined
    const target = normalize(url)
    if (old && old.url !== target.href)
      throw new Problem("Add a new monitor for a different URL to preserve history.")
    if (config.interval < minimumUnverifiedInterval && !(old ? old.verified || old.demo : localPreview))
      throw new Problem("Checks every minute need verified ownership. Choose 5 minutes or longer.")
    if (!old) {
      if (!authorized || user.demo)
        throw new Problem("Create a real account before monitoring a website.", 403)
      if ((await db.site.count({ where: { userId } })) >= 50)
        throw new Problem("This workspace has reached 50 sites.")
      await rateLimit("site:" + userId, 30, 3600)
      await destination(target.hostname).catch(() => {
        throw new Problem("This domain must resolve to a public address.")
      })
    }
    const item = old
      ? await db.site.update({
          where: { id: old.id },
          data: { ...config, lease: null, leaseUntil: null, due: new Date() },
        })
      : await db.site.create({ data: { ...config, userId, url: target.href, verified: localPreview } })
    await log((old ? "Edited " : "Added ") + item.name)
    // The monitor is already saved, so a failed first check must not report a failed save.
    if (!old)
      await checkSite(item.id).catch((err) => console.error("First check failed", item.id, err.message))
    return { id: item.id }
  }
  if (["remove", "toggle", "check", "verify", "schedule"].includes(kind)) {
    const site = await ownSite(basic.parse(raw).id)
    const key = { id: site.id, userId }
    if (kind === "remove") await db.site.delete({ where: key })
    if (kind === "toggle")
      await db.site.update({
        where: key,
        data: { enabled: !site.enabled, lease: null, leaseUntil: null, due: new Date() },
      })
    if (kind === "check" || kind === "verify") {
      if (user.demo) throw new Problem("Checks are disabled for demo records.")
      await rateLimit("check:" + userId, 15, 60)
      await rateLimit("check-site:" + site.id, 4, 60)
      // Shared across accounts, so many users cannot direct manual checks at one host.
      if (!site.verified) await rateLimit("check-host:" + normalize(site.url).hostname, 10, 60)
      if (kind === "verify") {
        if (!(await proof(site.url, site.challenge)))
          throw new Problem(
            "Verification file or TXT record not found. Deploy the file or wait for DNS propagation, then retry.",
          )
        await db.site.update({ where: key, data: { verified: true } })
      }
      await checkSite(site.id, true)
    }
    if (kind === "schedule") {
      const { title, start, end } = z
        .object({ title: text, start: z.coerce.date(), end: z.coerce.date() })
        .parse(raw)
      if (end <= start || end <= new Date() || start.getTime() < Date.now() - 60000)
        throw new Problem("Choose an upcoming maintenance window with a later end.")
      await db.maintenance.create({ data: { siteId: site.id, title, start, end } })
    }
    await log(
      (
        {
          remove: "Deleted",
          toggle: site.enabled ? "Paused" : "Resumed",
          check: "Checked",
          verify: "Verified",
          schedule: "Scheduled maintenance for",
        } as Record<string, string>
      )[kind] +
        " " +
        site.name,
    )
    return {}
  }
  if (kind === "cancel") {
    const result = await db.maintenance.deleteMany({
      where: { id: basic.parse(raw).id, site: { userId } },
    })
    if (!result.count) throw new Problem("Maintenance window not found.", 404)
    await log("Cancelled maintenance")
  } else if (kind === "incident") {
    const {
      id: ticket,
      stage,
      note,
    } = z
      .object({
        id,
        stage: z.enum(["open", "investigating", "resolved"]),
        note: z.string().trim().max(400),
      })
      .parse(raw)
    const issue = await db.incident.findFirst({ where: { id: ticket, site: { userId } } })
    if (!issue) throw new Problem("Incident not found.", 404)
    if (
      stage !== "resolved" &&
      issue.stage === "resolved" &&
      (await db.incident.findFirst({ where: { siteId: issue.siteId, kind: issue.kind, ended: null } }))
    )
      throw new Problem("There is already an active incident of this type.")
    await db.incident.update({
      where: { id: ticket },
      data: {
        stage,
        ended: stage === "resolved" ? issue.ended || new Date() : null,
        events: { create: { message: user.name + " · " + stage + (note ? " · " + note : "") } },
      },
    })
    await log("Updated incident · " + issue.title)
  } else if (kind === "read") {
    const input = z.object({ id: id.optional() }).parse(raw)
    await db.alert.updateMany({ where: { userId, id: input.id }, data: { read: true } })
  } else if (kind === "page") {
    const {
      id: pageId,
      sites,
      ...config
    } = z
      .object({
        id: id.optional(),
        title: text,
        slug: z
          .string()
          .regex(/^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/, "Use 3–60 lowercase letters, numbers or hyphens."),
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        published: z.boolean(),
        sites: z.array(id).min(1, "Choose at least one website.").max(50),
      })
      .parse(raw)
    const selected = await db.site.findMany({
      where: { userId, id: { in: sites } },
      select: { id: true },
    })
    if (selected.length !== sites.length) throw new Problem("Invalid website selection.")
    if (pageId)
      await db.statusPage.update({
        where: { id: pageId, userId },
        data: { ...config, sites: { set: selected } },
      })
    else await db.statusPage.create({ data: { ...config, userId, sites: { connect: selected } } })
    await log("Saved status page · " + config.slug)
  } else if (kind === "delete-page") {
    await db.statusPage.delete({ where: { id: basic.parse(raw).id, userId } })
    await log("Deleted status page")
  } else if (kind === "email-code") {
    if (!process.env.SMTP_URL || !process.env.MAIL_FROM || user.demo)
      throw new Problem("Email delivery is unavailable.")
    if (user.emailVerified) throw new Problem("Email is already verified.")
    await rateLimit("confirm:" + userId, 3, 3600)
    const token = randomBytes(12).toString("hex")
    const emailDigest = createHash("sha256").update(token).digest("hex")
    await db.user.update({
      where: { id: userId },
      data: { emailDigest, emailExpires: new Date(Date.now() + 15 * 60000) },
    })
    try {
      const mail = nodemailer.createTransport(process.env.SMTP_URL)
      await mail.sendMail({
        from: process.env.MAIL_FROM,
        to: user.email,
        subject: "Confirm your WebOps Nexus email",
        text:
          "Enter this confirmation code in Settings within 15 minutes.\n\n" +
          token +
          "\n\nIf you did not request this code, ignore this email.",
      })
    } catch {
      throw new Problem("Email delivery failed. Check the SMTP configuration.", 502)
    }
  } else if (kind === "email-confirm") {
    await rateLimit("verify:" + userId, 10, 900)
    const token = z.object({ code: z.string().trim().length(24) }).parse(raw).code
    const verified = await db.user.updateMany({
      where: {
        id: userId,
        emailDigest: createHash("sha256").update(token).digest("hex"),
        emailExpires: { gt: new Date() },
      },
      data: { emailVerified: true, emailDigest: null, emailExpires: null },
    })
    if (!verified.count) throw new Problem("The code is invalid or has expired.")
    await log("Confirmed email address")
  } else if (kind === "profile") {
    const data = z
      .object({ name: text, emailAlerts: z.boolean(), expiryDays: z.number().int().min(1).max(120) })
      .parse(raw)
    if (
      data.emailAlerts &&
      (!user.emailVerified || !process.env.SMTP_URL || !process.env.MAIL_FROM || user.demo)
    )
      throw new Problem("Email delivery is unavailable.")
    await db.user.update({ where: { id: userId }, data })
    if (!data.emailAlerts)
      await db.alert.updateMany({ where: { userId, mail: "queued" }, data: { mail: "off" } })
    await log("Updated profile and alert settings")
  } else if (kind === "password") {
    const { old, password } = z
      .object({ old: z.string().max(128), password: credentials.shape.password })
      .parse(raw)
    await rateLimit("password:" + userId, 6, 600)
    if (user.demo || !(await verifyPassword(old, user.password)))
      throw new Problem("Current password is incorrect.")
    await db.$transaction([
      db.user.update({ where: { id: userId }, data: { password: await hashPassword(password) } }),
      db.session.deleteMany({ where: { userId } }),
    ])
    await signIn(userId)
    await log("Changed password and revoked existing sessions")
  } else if (kind === "admin") {
    if (user.role !== "ADMIN") throw new Problem("Administrator access required.", 403)
    const { id: target, ...data } = z
      .object({ id, role: z.enum(["ADMIN", "USER"]), disabled: z.boolean() })
      .parse(raw)
    if (target === userId) throw new Problem("You cannot modify your own access here.")
    await db.$transaction([
      db.user.update({ where: { id: target, demo: false }, data }),
      db.session.deleteMany({ where: { userId: target } }),
      log("Changed access for " + target + " to " + (data.disabled ? "disabled" : data.role)),
    ])
  } else if (kind === "ask") {
    const input = z
      .object({
        question: z.string().trim().min(1).max(500),
        id: id.optional(),
        days: z.number().int().min(1).max(30),
      })
      .parse(raw)
    await rateLimit("ai:" + userId, 20, 600)
    return assist(user, input)
  } else throw new Problem("Unknown operation.", 404)
  return {}
}
