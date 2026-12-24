import "dotenv/config"
import test from "node:test"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { record } from "../lib/monitor"
import { db } from "../lib/db"
import { action } from "../lib/actions"
import { snapshot } from "../lib/snapshot"
import { securityHeaders } from "../lib/network"

// Always use fresh accounts on the local database. No external domains are contacted.
test("PostgreSQL transactions, ownership, reporting and recovery", async (t) => {
  assert.equal(new URL(process.env.DATABASE_URL!).hostname, "127.0.0.1")
  const ids = [randomUUID(), randomUUID()]
  t.after(async () => {
    await db.user.deleteMany({ where: { id: { in: ids } } })
    await db.$disconnect()
  })
  const [owner, other] = await Promise.all(
    ids.map((id) =>
      db.user.create({
        data: { id, name: "Integration", email: id + "@example.invalid", password: "" },
      }),
    ),
  )
  const site = await db.site.create({
    data: { name: "Flow", url: "https://fixture.invalid/", project: "Tests", userId: owner.id },
  })
  const id = site.id
  const sample = (code: number, ms = 100) =>
    db.$transaction((tx) =>
      record(
        tx,
        site,
        {
          code,
          ms,
          loadMs: ms + 50,
          secure: true,
          sslUntil: null,
          error: null,
          headers: securityHeaders,
        },
        null,
      ),
    )
  await t.test("other users cannot mutate or publish the site", async () => {
    await assert.rejects(action(other, "remove", { id }), /not found/)
    await assert.rejects(
      action(other, "page", {
        title: "Other",
        slug: "other-test",
        color: "#000000",
        published: true,
        sites: [id],
      }),
      /Invalid website/,
    )
    await assert.rejects(
      action(other, "admin", { id: owner.id, role: "ADMIN", disabled: false }),
      /Administrator/,
    )
  })
  await t.test("repeated failures open one incident and one alert", async () => {
    await sample(503)
    await sample(503)
    assert.equal(await db.incident.count({ where: { siteId: id } }), 1)
    assert.equal(await db.alert.count({ where: { userId: owner.id } }), 1)
  })
  await t.test("investigation and automatic recovery preserve a timeline", async () => {
    const ticket = await db.incident.findFirstOrThrow({ where: { siteId: id } })
    await action(owner, "incident", { id: ticket.id, stage: "investigating", note: "Review" })
    await sample(200)
    const resolved = await db.incident.findUniqueOrThrow({
      where: { id: ticket.id },
      include: { events: true },
    })
    assert.equal(resolved.stage, "resolved")
    assert.equal(resolved.events.length, 3)
  })
  await t.test("thresholds open and resolve degradation", async () => {
    await sample(200, 1500)
    await sample(200)
    assert.equal(await db.incident.count({ where: { siteId: id, stage: "resolved" } }), 2)
  })
  await t.test("maintenance suppresses new incidents without losing samples", async () => {
    await db.maintenance.create({
      data: {
        siteId: id,
        title: "Window",
        start: new Date(Date.now() - 60000),
        end: new Date(Date.now() + 60000),
      },
    })
    await sample(500)
    const data = await snapshot(owner, new URLSearchParams())
    assert.equal(data.incidents.length, 2)
    assert.equal(data.stats.count, 6)
    assert.equal(data.stats.uptime, 50)
    assert.equal((await snapshot(other, new URLSearchParams())).sites.length, 0)
  })
  await t.test(
    "administrator can suspend and restore another account, invalidating its sessions",
    async () => {
      const admin = await db.user.update({ where: { id: owner.id }, data: { role: "ADMIN" } })
      await db.session.create({
        data: { digest: randomUUID(), userId: other.id, expires: new Date(Date.now() + 60000) },
      })
      await action(admin, "admin", { id: other.id, role: "USER", disabled: true })
      assert.equal(await db.session.count({ where: { userId: other.id } }), 0)
      assert.ok((await db.user.findUniqueOrThrow({ where: { id: other.id } })).disabled)
      await action(admin, "admin", { id: other.id, role: "ADMIN", disabled: false })
      assert.equal((await db.user.findUniqueOrThrow({ where: { id: other.id } })).role, "ADMIN")
      await assert.rejects(
        action(admin, "admin", { id: admin.id, role: "USER", disabled: true }),
        /own access/,
      )
    },
  )
  await t.test("unverified addresses cannot receive incident emails", async () => {
    await assert.rejects(
      action(owner, "profile", { name: owner.name, emailAlerts: true, expiryDays: 30 }),
      /unavailable/,
    )
    await assert.rejects(
      action(owner, "email-confirm", { code: "0".repeat(24) }),
      /invalid or has expired/,
    )
  })
  await t.test("monitor deletion cascades to checks", async () => {
    await action(owner, "remove", { id })
    assert.equal(await db.check.count({ where: { siteId: id } }), 0)
  })
})
