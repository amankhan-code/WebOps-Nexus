import type { State } from "@prisma/client"
export type Bucket = {
  siteId: string
  slot: number
  count: number
  down: number
  slow: number
  total: number
  timed: number
  load: number
  loaded: number
}
export const pct = (n: number | null) => (n === null ? "—" : n.toFixed(2) + "%")
export const millis = (n: number | null) => (n === null ? "—" : Math.round(n) + " ms")
export function summarize(points: Bucket[]) {
  let total = 0,
    timed = 0,
    down = 0,
    count = 0,
    load = 0,
    loaded = 0,
    slow = 0
  for (const p of points) {
    total += p.total
    timed += p.timed
    count += p.count
    down += p.down
    load += p.load
    loaded += p.loaded
    slow += p.slow
  }
  const ms = timed ? Math.round(total / timed) : null
  return {
    ms,
    uptime: count ? (100 * (count - down)) / count : null,
    count,
    down,
    slow,
    load: loaded ? Math.round(load / loaded) : null,
    score: ms === null ? null : Math.round(Math.max(0, 100 - ms / 30 - (50 * down) / count)),
  }
}
export function health(sites: { state: State; enabled: boolean }[]) {
  const monitored = sites.filter((s) => s.enabled && s.state !== "pending")
  const counts = { online: 0, offline: 0, degraded: 0, pending: 0 }
  monitored.forEach((s) => counts[s.state]++)
  const score = monitored.length
    ? Math.round((100 * (counts.online + 0.5 * counts.degraded)) / monitored.length)
    : null
  return { ...counts, score }
}
export function risk(
  site: { hasResponse: boolean; secure: boolean; headers: string[]; sslUntil: string | null },
  now: number,
) {
  if (!site.hasResponse) return null
  return Math.min(
    100,
    (site.secure ? 0 : 45) +
      (6 - site.headers.length) * 6 +
      (site.sslUntil && Date.parse(site.sslUntil) - now < 14 * 86400000 ? 19 : 0),
  )
}
export function series(points: Bucket[], start: number, end: number) {
  const rows = Array.from({ length: 96 }, () => [] as Bucket[])
  for (const p of points) if (p.slot >= 0 && p.slot < 96) rows[p.slot].push(p)
  return rows.map((part, i) => ({ at: start + ((end - start) * i) / 96, ...summarize(part) }))
}
