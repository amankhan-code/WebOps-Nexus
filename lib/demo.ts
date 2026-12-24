import { randomUUID } from "node:crypto"
import type { Prisma, State } from "@prisma/client"
import { db } from "./db"
import { securityHeaders } from "./network"

// A private teaching workspace. These fixtures never enter the network queue.
const fixtures = [
  ["Linear", "linear.app", "Product", 154],
  ["Vercel", "vercel.com", "Infrastructure", 108],
  ["Stripe API", "api.stripe.com", "Payments", 285],
  ["GitHub", "github.com", "Development", 190],
  ["Notion", "notion.so", "Product", 208],
  ["Figma", "figma.com", "Design", 181],
  ["Supabase", "supabase.com", "Infrastructure", 164],
  ["Cloudflare", "cloudflare.com", "Infrastructure", 97],
  ["Sentry", "sentry.io", "Development", 224],
  ["Slack", "slack.com", "Product", 246],
  ["Framer", "framer.com", "Design", 172],
  ["Raycast", "raycast.com", "Product", 212],
] as const
export async function makeDemo() {
  const now = Date.now(),
    minute = 60000
  const ago = (n: number) => new Date(now - n * minute)
  const checks: Prisma.CheckCreateManyInput[] = []
  const userId = randomUUID()
  const sites = fixtures.map(([name, host, project, base], i) => {
    const id = randomUUID()
    const state: State = i === 2 ? "degraded" : i === 4 ? "offline" : "online"
    for (let j = 0; j < 576; j++) {
      const age = j < 288 ? j * 5 : 1440 + (j - 288) * 150
      if (age > (45 - i * 3.5) * 1440) continue
      const at = ago(age + i * 0.05 + 0.17)
      const down =
        (i === 4 && j <= 2) ||
        (j === 84 && i === 7) ||
        (i === 1 && j === 147) ||
        (j > 288 && (j * 7 + i * 17) % 111 === 0)
      const slow =
        (i === 2 && j <= 5) ||
        (i === 8 && j >= 103 && j <= 109) ||
        (i === 4 && j === 65) ||
        (i === 2 && j >= 188 && j <= 198) ||
        (i === 6 && j >= 48 && j <= 51) ||
        (i === 0 && j >= 222 && j <= 224) ||
        (i === 9 && j >= 110 && j <= 113)
      const t = Math.floor(j / 3)
      const peak = [6, 16, 31, 37, 52, 53, 68, 81, 90].includes(t % 96)
      const wave =
        26 * Math.sin(t * 0.32) +
        14 * Math.cos(t * 0.76) +
        14 * Math.sin(t * 1.96) +
        12 * Math.cos(t * 3.05)
      const ms = Math.max(
        48,
        Math.round(
          base +
            wave +
            (peak ? 65 : 0) +
            Math.sin(i * 34 + j * 20) * 26 +
            (slow ? 515 : 0) +
            (age > 1440 ? 30 : 0),
        ),
      )
      checks.push({
        siteId: id,
        at,
        state: down ? "offline" : slow ? "degraded" : "online",
        ms,
        code: down ? 503 : 200,
        loadMs:
          ms +
          85 +
          i * 6 +
          Math.round(
            32 * Math.sin(t * 0.22) +
              23 * Math.sin(t * 0.48) +
              17 * Math.cos(t * 1.39) +
              ([11, 12, 25, 42, 60, 77, 78, 87].includes(t % 96) ? 78 : 0),
          ),
      })
    }
    return {
      userId,
      id,
      name,
      url: "https://" + host + "/",
      project,
      threshold: 500,
      demo: true,
      state,
      checkedAt: ago(i * 0.05 + 0.17),
      secure: true,
      hasResponse: true,
      sslUntil: ago(-(i === 7 ? 18 : 65 + i * 8) * 1440),
      domainUntil: ago(-(340 + i) * 1440),
      headers: securityHeaders.slice(0, 6 - (i % 3)),
      createdAt: ago((45 - i * 3.5) * 1440),
    }
  })
  const events = [
    { i: 4, kind: "down", title: "HTTP 503 · Service unavailable", severity: "critical", age: 10 },
    { i: 2, kind: "slow", title: "High response time", severity: "warning", age: 25 },
    { i: 7, kind: "down", title: "Temporary outage", severity: "critical", age: 420 },
    {
      i: 1,
      kind: "down",
      title: "HTTP 503 · Service unavailable",
      severity: "critical",
      age: 735,
      duration: 5,
    },
    ...[
      [8, 545, 35],
      [4, 325, 5],
      [2, 990, 55],
      [6, 255, 20],
      [0, 1120, 15],
      [9, 565, 20],
    ].map(([i, age, duration]) => ({
      i,
      age,
      duration,
      kind: "slow",
      title: "Response exceeded 500 ms",
      severity: "warning" as const,
    })),
  ] as const
  await db.$transaction(
    async (tx) => {
      await tx.user.create({
        data: {
          id: userId,
          name: "Alex Morgan",
          demo: true,
          email: userId + "@demo.invalid",
          password: "",
        },
      })
      await tx.site.createMany({ data: sites })
      for (let n = 0; n < checks.length; n += 1000)
        await tx.check.createMany({ data: checks.slice(n, n + 1000) })
      for (const [idx, e] of events.entries()) {
        const started = ago(e.age),
          ended = idx > 1 ? ago(e.age - ("duration" in e ? e.duration : 5)) : null
        const siteId = sites[e.i].id
        await tx.incident.create({
          data: {
            siteId,
            title: e.title,
            kind: e.kind,
            severity: e.severity,
            started,
            ended,
            stage: ended ? "resolved" : idx === 1 ? "investigating" : "open",
            events: {
              create: [
                { at: started, message: e.title },
                ...(ended
                  ? [{ at: ended, message: "Recovered" }]
                  : idx === 1
                    ? [{ at: ago(15), message: "Investigation started" }]
                    : []),
              ],
            },
          },
        })
        await tx.alert.create({
          data: {
            userId,
            siteId,
            title: sites[e.i].name + " · " + e.title,
            at: started,
            severity: e.severity,
            read: !!ended,
          },
        })
      }
    },
    { timeout: 30000 },
  )
  return userId
}
