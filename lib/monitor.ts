import { randomUUID } from "node:crypto"
import type { Prisma, Site, Severity } from "@prisma/client"
import { db } from "./db"
import { localPreview, Problem } from "./auth"
import { proof, probe, registrationExpiry, type Reading } from "./network"

// Ownership proof is optional. Sites without it are checked no faster than this.
export const minimumUnverifiedInterval = 300
export function nextDelay(site: Pick<Site, "interval" | "verified">) {
  return site.verified ? site.interval : Math.max(site.interval, minimumUnverifiedInterval)
}
export function classify(r: Reading, threshold: number) {
  if (!r.code || r.code < 200 || r.code >= 400) return "offline"
  return r.ms !== null && r.ms > threshold ? "degraded" : "online"
}
export function findings(
  r: Reading,
  site: Pick<Site, "threshold" | "sslUntil" | "domainUntil">,
  days: number,
) {
  const status = classify(r, site.threshold)
  const issues = new Map<string, { title: string; severity: Severity }>()
  if (status === "offline")
    issues.set("down", {
      title: "Website unavailable · " + (r.error || "HTTP " + r.code),
      severity: "critical",
    })
  if (status === "degraded")
    issues.set("slow", { title: "Response exceeded " + site.threshold + " ms", severity: "warning" })
  for (const [key, label, date] of [
    ["ssl", "TLS certificate", r.sslUntil || site.sslUntil],
    ["domain", "Domain", site.domainUntil],
  ] as const) {
    if (date && date.getTime() < Date.now() + days * 86400000)
      issues.set(key, {
        title:
          label +
          (date.getTime() > Date.now() ? " expires " : " expired ") +
          date.toISOString().slice(0, 10),
        severity: "warning",
      })
  }
  if (r.code && !r.secure)
    issues.set("http", { title: "Unencrypted HTTP endpoint", severity: "warning" })
  if (r.code && !r.headers.includes("content-security-policy"))
    issues.set("csp", { title: "Content Security Policy missing", severity: "info" })
  return issues
}

type Tx = Prisma.TransactionClient
export async function record(
  tx: Tx,
  site: Site,
  reading: Reading,
  expiry: Date | null | undefined,
  at = new Date(),
) {
  const user = await tx.user.findUniqueOrThrow({ where: { id: site.userId } })
  const state = classify(reading, site.threshold)
  const { code, ms, loadMs, error } = reading
  await tx.check.create({ data: { siteId: site.id, at, code, ms, loadMs, error, state } })
  const updated = await tx.site.update({
    where: { id: site.id },
    data: {
      state,
      checkedAt: at,
      lease: null,
      leaseUntil: null,
      due: new Date(at.getTime() + nextDelay(site) * 1000),
      ...(code
        ? {
            secure: reading.secure,
            headers: reading.headers,
            sslUntil: reading.sslUntil,
            hasResponse: true,
          }
        : {}),
      ...(expiry !== undefined ? { domainUntil: expiry ?? site.domainUntil, domainChecked: at } : {}),
    },
  })
  const maintenance = await tx.maintenance.findFirst({
    where: { siteId: site.id, start: { lte: at }, end: { gt: at } },
  })
  const active = await tx.incident.findMany({ where: { siteId: site.id, stage: { not: "resolved" } } })
  const issues = findings(reading, updated, user.expiryDays)
  const alert = async (title: string, severity: Severity) =>
    tx.alert.create({
      data: {
        title: site.name + " · " + title,
        userId: site.userId,
        siteId: site.id,
        severity,
        at,
        mail: user.emailAlerts && user.emailVerified && !user.demo ? "queued" : "off",
      },
    })
  for (const old of active) {
    if (issues.has(old.kind) || (!code && ["slow", "http", "csp"].includes(old.kind))) continue
    await tx.incident.update({
      where: { id: old.id },
      data: {
        stage: "resolved",
        ended: at,
        events: { create: { at, message: "Automatic recovery confirmed by a new check." } },
      },
    })
    if (!maintenance) await alert("Resolved · " + old.title, "info")
  }
  if (maintenance) return
  for (const [kind, issue] of issues) {
    if (active.some((row) => row.kind === kind)) continue
    await tx.incident.create({
      data: {
        ...issue,
        kind,
        siteId: site.id,
        started: at,
        events: { create: { message: issue.title, at } },
      },
    })
    await alert(issue.title, issue.severity)
  }
}

// Conditional lease acquisition excludes parallel workers. A stale result cannot
// overwrite a paused, edited or deleted target.
export async function checkSite(id: string, manual = false) {
  const lease = randomUUID(),
    now = new Date()
  const claim = await db.site.updateMany({
    where: {
      id,
      demo: false,
      enabled: true,
      user: { disabled: false },
      ...(manual ? {} : { due: { lte: now } }),
      OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }],
    },
    data: { lease, leaseUntil: new Date(Date.now() + 60000) },
  })
  if (!claim.count) {
    if (manual) throw new Problem("This monitor is paused, simulated or already running.", 409)
    return
  }
  let site = await db.site.findFirst({ where: { id, lease } })
  if (!site) return
  const needsExpiry = !site.domainChecked || Date.now() - site.domainChecked.getTime() > 86400000
  // Losing proof only removes the faster interval. Checks continue as an unverified site.
  if (needsExpiry && site.verified && !localPreview && !(await proof(site.url, site.challenge))) {
    const unproven: Site = { ...site, verified: false }
    await db.$transaction(async (tx) => {
      const lost = await tx.site.updateMany({ where: { id, lease }, data: { verified: false } })
      if (lost.count)
        await tx.alert.create({
          data: {
            userId: unproven.userId,
            siteId: id,
            title:
              unproven.name + " · Ownership proof not found. Checks continue every 5 minutes or slower.",
            severity: "warning",
          },
        })
    })
    site = unproven
  }
  const target = site
  const [r, expiry] = await Promise.all([
    probe(target.url),
    needsExpiry ? registrationExpiry(target.url).catch(() => null) : undefined,
  ])
  await db.$transaction(async (tx) => {
    const lock = await tx.site.updateMany({ where: { id, lease }, data: { leaseUntil: null } })
    if (lock.count) await record(tx, target, r, expiry)
  })
}
export async function tick() {
  const now = new Date()
  const due = await db.site.findMany({
    where: {
      enabled: true,
      demo: false,
      user: { disabled: false },
      due: { lte: now },
      OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }],
    },
    orderBy: { due: "asc" },
    take: 8,
    select: { id: true },
  })
  await Promise.all(
    due.map((s) => checkSite(s.id).catch((err) => console.error("Monitor failed", s.id, err.message))),
  )
}
