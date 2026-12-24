import { notFound } from "next/navigation"
import { db } from "@/lib/db"
import { pct } from "@/lib/analytics"
import { Brand, Status } from "@/components/ui"

export const dynamic = "force-dynamic"
export default async function PublicStatus({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const now = new Date(),
    from = new Date(now.getTime() - 30 * 86400000)
  const page = await db.statusPage.findFirst({
    where: { slug, published: true, user: { disabled: false } },
    select: {
      title: true,
      color: true,
      user: { select: { demo: true } },
      sites: {
        select: {
          id: true,
          name: true,
          enabled: true,
          state: true,
          checkedAt: true,
          interval: true,
          incidents: { where: { ended: null }, select: { title: true, stage: true, started: true } },
          windows: { where: { end: { gte: now } }, select: { title: true, start: true, end: true } },
          _count: { select: { checks: { where: { at: { gte: from } } } } },
        },
        orderBy: { name: "asc" },
      },
    },
  })
  if (!page) notFound()
  const failed = await db.check.groupBy({
    by: ["siteId"],
    where: { siteId: { in: page.sites.map((s) => s.id) }, at: { gte: from }, state: "offline" },
    _count: true,
  })
  const sites = page.sites.map((s) => ({
    ...s,
    state: !s.enabled
      ? "paused"
      : !page.user.demo && s.checkedAt && now.getTime() - s.checkedAt.getTime() > s.interval * 2500
        ? "unknown"
        : s.state,
    uptime: s._count.checks
      ? 100 * (1 - (failed.find((x) => x.siteId === s.id)?._count || 0) / s._count.checks)
      : null,
  }))
  const rows = sites.flatMap((s) => s.incidents.map((i) => ({ ...i, site: s.name })))
  const windows = sites.flatMap((s) => s.windows.map((w) => ({ ...w, site: s.name })))
  const healthy = sites.length > 0 && sites.every((s) => s.state === "online") && !rows.length
  return (
    <main className="public-view flow">
      <div className="spread">
        <Brand />
        {page.user.demo && <span className="demo-pill">Demo data</span>}
      </div>
      <h1 className="break-all mt-7">{page.title}</h1>
      <div className="panel pad" style={{ borderLeft: "4px solid " + page.color }}>
        <h2>
          {healthy ? "All systems operational" : rows.length ? "Active incidents" : "Service status"}
        </h2>
        <p>As of {now.toUTCString()}</p>
      </div>
      <section className="panel">
        <div className="panel-head">
          <h2>Services</h2>
          <small>30-day uptime</small>
        </div>
        {sites.map((s) => (
          <div className="list-row" key={s.id}>
            <b className="grow">{s.name}</b>
            <Status value={s.state} />
            <span>{pct(s.uptime)}</span>
          </div>
        ))}
      </section>
      <section className="panel pad stack">
        <h2>Active incidents</h2>
        {!rows.length && <p>No active incidents.</p>}
        {rows.map((i, n) => (
          <div key={n}>
            <b>
              {i.site} · {i.title}
            </b>
            <p>
              {i.stage} · {i.started.toUTCString()}
            </p>
          </div>
        ))}
      </section>
      {!!windows.length && (
        <section className="panel pad stack">
          <h2>Maintenance</h2>
          {windows.map((w, n) => (
            <div key={n}>
              <b>
                {w.site} · {w.title}
              </b>
              <p>
                {w.start.toUTCString()} – {w.end.toUTCString()}
              </p>
            </div>
          ))}
        </section>
      )}
    </main>
  )
}
