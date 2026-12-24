import type { User } from "@prisma/client"
import { db } from "./db"
import { Problem, localPreview } from "./auth"
import { summarize, type Bucket } from "./analytics"

type Wire<T> = T extends Date
  ? string
  : T extends (infer V)[]
    ? Wire<V>[]
    : T extends object
      ? { [K in keyof T]: Wire<T[K]> }
      : T
export type Workspace = Wire<Awaited<ReturnType<typeof snapshot>>>
export type Website = Workspace["sites"][number]
export type Ticket = Workspace["incidents"][number]
export function range(query: URLSearchParams, now: number) {
  const days = Number(query.get("days") || 1)
  const end = query.has("end") ? Number(query.get("end")) : now
  const start = query.has("start") ? Number(query.get("start")) : end - days * 86400000
  if (
    ![start, end].every(Number.isSafeInteger) ||
    end > now + 86400000 ||
    end - start < 60000 ||
    end - start > 32 * 86400000 ||
    start < 0
  )
    throw new Problem("Select a date range of up to 31 days.")
  return { start, end }
}
export async function snapshot(user: User, q: URLSearchParams) {
  const userId = user.id
  const now = user.demo ? user.createdAt.getTime() + 1000 : Date.now()
  const { start, end } = range(q, now)
  const span = end - start
  const [sites, points, incidents, alerts, pages, logs, members] = await Promise.all([
    db.site.findMany({
      where: { userId },
      orderBy: [{ createdAt: "asc" }, { checkedAt: "desc" }],
      include: {
        windows: { where: { end: { gte: new Date(start) } }, orderBy: { start: "asc" } },
        checks: {
          select: { at: true, code: true, ms: true, loadMs: true, error: true, state: true },
          orderBy: { at: "desc" },
          take: 12,
        },
      },
    }),
    db.$queryRaw<Bucket[]>`
      SELECT c."siteId", floor(extract(epoch FROM (c."at"-${new Date(start)}::timestamp))*96000/${span})::int AS slot,
        count(*)::int AS count, (count(*) FILTER (WHERE c.state='offline'))::int AS down,
        (count(*) FILTER (WHERE c.state='degraded'))::int AS slow,
        coalesce(sum(c.ms),0)::float8 AS total, count(c.ms)::int AS timed,
        coalesce(sum(c."loadMs"),0)::float8 AS load, count(c."loadMs")::int AS loaded
      FROM "Check" c JOIN "Site" s ON s.id=c."siteId"
      WHERE s."userId"=${userId} AND c."at">=${new Date(start - span)} AND c."at"<${new Date(end)}
      GROUP BY 1,2 ORDER BY 2`,
    db.incident.findMany({
      where: {
        site: { userId },
        OR: [
          { ended: null },
          { ended: { gte: new Date(start - span) }, started: { lt: new Date(end) } },
        ],
      },
      include: { events: { orderBy: { at: "asc" } } },
      orderBy: { started: "desc" },
    }),
    db.alert.findMany({ where: { userId }, take: 100, orderBy: { at: "desc" } }),
    db.statusPage.findMany({ where: { userId }, include: { sites: { select: { id: true } } } }),
    db.audit.findMany({ where: { userId }, take: 50, orderBy: { at: "desc" } }),
    user.role === "ADMIN"
      ? db.user.findMany({
          where: { demo: false },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            disabled: true,
            createdAt: true,
            _count: { select: { sites: true } },
          },
          orderBy: { createdAt: "desc" },
        })
      : [],
  ])
  const current = points.filter((p) => p.slot >= 0),
    previous = points.filter((p) => p.slot < 0)
  return {
    now,
    start,
    end,
    localPreview,
    ai: !!process.env.AI_API_KEY && !user.demo,
    smtp: !!(process.env.SMTP_URL && process.env.MAIL_FROM) && !user.demo,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      demo: user.demo,
      emailVerified: user.emailVerified,
      emailAlerts: user.emailAlerts,
      expiryDays: user.expiryDays,
    },
    sites: sites.map(({ lease, checks, ...site }) => {
      const history = current.filter((p) => p.siteId === site.id)
      return {
        ...site,
        busy: !!lease && !!site.leaseUntil && site.leaseUntil.getTime() > now,
        checks,
        history,
        stats: summarize(history),
        previous: summarize(previous.filter((p) => p.siteId === site.id)),
      }
    }),
    stats: summarize(current),
    previous: summarize(previous),
    incidents,
    alerts,
    pages,
    logs,
    members,
  }
}
