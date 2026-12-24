import "dotenv/config"
import { setTimeout as pause } from "node:timers/promises"
import nodemailer from "nodemailer"
import { db } from "./lib/db"
import { tick } from "./lib/monitor"

const transport = process.env.SMTP_URL ? nodemailer.createTransport(process.env.SMTP_URL) : null
async function deliver() {
  if (!transport || !process.env.MAIL_FROM) return
  const queue = await db.alert.findMany({
    where: {
      mail: "queued",
      retryAt: { lte: new Date() },
      user: { disabled: false, emailVerified: true, emailAlerts: true, demo: false },
    },
    include: { user: true },
    take: 10,
  })
  for (const item of queue) {
    const claimed = await db.alert.updateMany({
      where: { id: item.id, mail: "queued", retryAt: { lte: new Date() } },
      data: { retryAt: new Date(Date.now() + 300000), attempts: { increment: 1 } },
    })
    if (!claimed.count) continue
    try {
      await transport.sendMail({
        from: process.env.MAIL_FROM,
        to: item.user.email,
        subject: "WebOps Nexus · " + item.severity,
        text: item.title + "\n" + item.at.toISOString(),
      })
      await db.alert.update({ where: { id: item.id }, data: { mail: "sent" } })
    } catch {
      if (item.attempts >= 4) await db.alert.update({ where: { id: item.id }, data: { mail: "failed" } })
    }
  }
}
async function cleanup() {
  await db.session.deleteMany({ where: { expires: { lt: new Date() } } })
  await db.rateLimit.deleteMany({ where: { reset: { lt: new Date() } } })
  await db.user.deleteMany({
    where: { demo: true, createdAt: { lt: new Date(Date.now() - 7 * 86400000) } },
  })
  await db.check.deleteMany({ where: { at: { lt: new Date(Date.now() - 100 * 86400000) } } })
}
const stop = new AbortController()
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => stop.abort())
async function loop(task: () => Promise<void>, ms: number) {
  do {
    try {
      await task()
    } catch (error) {
      console.error(task.name, error)
    }
    if (process.argv.includes("--once")) break
    await pause(ms, undefined, { signal: stop.signal }).catch(() => {})
  } while (!stop.signal.aborted)
}

console.log("Nexus monitoring worker started")
Promise.all([loop(tick, 3000), loop(deliver, 10000), loop(cleanup, 3600000)]).then(async () => {
  await db.$disconnect()
})
