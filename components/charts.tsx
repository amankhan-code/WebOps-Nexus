"use client"
import { useId, useState } from "react"
import { AreaChart, Area, ResponsiveContainer, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts"
import {
  Globe2,
  Activity,
  Timer,
  TriangleAlert,
  ArrowUpRight,
  ArrowDownRight,
  Info,
  ArrowRight,
  ChevronRight,
} from "lucide-react"
import { Empty, Header, Select, SiteIcon, Status, dateTime, elapsed, cn, type Controls } from "./ui"
import type { Website, Workspace } from "@/lib/snapshot"
import { millis, pct, series, health } from "@/lib/analytics"

function Spark({ values, color }: { values: (number | null)[]; color: string }) {
  const id = useId().replace(/:/g, "")
  if (values.filter((v) => v !== null).length < 2) return null
  return (
    <div className="spark">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <AreaChart
          accessibilityLayer={false}
          data={values.map((y) => ({ y }))}
          margin={{ top: 3, left: 1, bottom: 2, right: 1 }}
        >
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop stopColor={color} stopOpacity={0.33} />
              <stop offset="1" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <YAxis hide domain={["dataMin", "dataMax"]} />
          <Area
            dataKey="y"
            type="monotone"
            dot={false}
            isAnimationActive={false}
            strokeWidth={1.8}
            stroke={color}
            fill={"url(#" + id + ")"}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
function Trend({
  diff,
  unit,
  inverse = false,
}: {
  diff: number | null
  unit: string
  inverse?: boolean
}) {
  if (diff === null) return <span className="muted">No comparison</span>
  const Arrow = diff >= 0 ? ArrowUpRight : ArrowDownRight
  return (
    <span
      className={cn("trend", diff === 0 ? "muted" : diff > 0 !== inverse ? "green-text" : "red-text")}
    >
      <Arrow size={15} />
      {+Math.abs(diff).toFixed(2)}
      {unit}
    </span>
  )
}
export function Metrics({ data, go }: Controls) {
  const { sites, incidents, stats, previous, start, end } = data
  const active = incidents.filter((i) => !i.ended)
  const samples = series(
    sites.flatMap((s) => s.history),
    start,
    end,
  )
  const times = Array.from({ length: 32 }, (_, i) => end - ((31 - i) * (end - start)) / 32)
  const countSites = (t: number) => sites.filter((s) => Date.parse(s.createdAt) <= t).length
  const countIssues = (t: number) =>
    incidents.filter(
      (i) => Date.parse(i.started) <= t && (!i.ended || Date.parse(i.ended) > t - (end - start) / 32),
    ).length
  const siteGrowth = times.map((_, i) => countSites(end - ((31 - i) * 45 * 86400000) / 31))
  const uptimeTrend = times.map((_, i) => {
    const part = samples.slice(i * 3, i * 3 + 3)
    const count = part.reduce((n, x) => n + x.count, 0)
    return count ? 100 * (1 - part.reduce((n, x) => n + x.down, 0) / count) : null
  })
  const delta = (x: number | null, y: number | null) => (x === null || y === null ? null : x - y)
  const cards = [
    {
      label: "Total websites",
      value: sites.length,
      icon: Globe2,
      color: "var(--violet)",
      path: "websites",
      trend: (
        <span className="muted">
          {sites.filter((s) => s.enabled && (s.verified || s.demo)).length} monitored
        </span>
      ),
      values: siteGrowth,
    },
    {
      label: "Avg. uptime",
      value: pct(stats.uptime),
      icon: Activity,
      color: "var(--green)",
      path: "uptime",
      trend: <Trend diff={delta(stats.uptime, previous.uptime)} unit="%" />,
      values: uptimeTrend,
    },
    {
      label: "Avg. response",
      value: stats.ms ?? "—",
      unit: stats.ms !== null ? "ms" : "",
      icon: Timer,
      color: "var(--cyan)",
      path: "performance",
      trend: <Trend inverse diff={delta(stats.ms, previous.ms)} unit=" ms" />,
      values: samples.filter((_, i) => i % 3 === 0).map((x) => x.ms),
    },
    {
      label: "Active incidents",
      value: active.length,
      icon: TriangleAlert,
      color: "var(--red)",
      path: "incidents",
      trend: (
        <span className="red-text">
          {active.filter((i) => i.severity === "critical").length} critical
        </span>
      ),
      values: times.map(countIssues),
    },
  ]
  return (
    <div className="metrics">
      {cards.map((c) => (
        <button
          key={c.label}
          onClick={() => go(c.path)}
          className="panel metric"
          style={{ "--tint": c.color } as React.CSSProperties}
        >
          <span className="row">
            <span className="metric-icon">
              <c.icon size={17} />
            </span>
            {c.label}
          </span>
          <strong>
            {c.value}
            {c.unit && <small> {c.unit}</small>}
          </strong>
          <div
            className="comparison"
            title={
              c.path === "uptime" || c.path === "performance"
                ? "Change from the preceding period"
                : undefined
            }
          >
            {c.trend}
            {["performance", "uptime"].includes(c.path) && previous.count > 0 && (
              <span className="vs"> vs prev.</span>
            )}
          </div>
          <div
            title={
              c.path === "websites"
                ? "Monitors added over 45 days"
                : c.path === "incidents"
                  ? "Incidents active in each interval"
                  : c.label + " over the selected period"
            }
          >
            <Spark color={c.color} values={c.values} />
          </div>
        </button>
      ))}
    </div>
  )
}

export function Chart({
  data,
  site,
  uptime = false,
}: {
  data: Workspace
  site?: Website
  uptime?: boolean
}) {
  const [selected, choose] = useState("")
  const [hidden, setHidden] = useState("")
  const id = useId().replace(/:/g, "")
  const sites = site ? [site] : data.sites.filter((s) => !selected || s.id === selected)
  const rows = series(
    sites.flatMap((s) => s.history),
    data.start,
    data.end,
  )
  const lines = uptime
    ? [{ key: "uptime", name: "Uptime", color: "var(--green)" }]
    : [
        { key: "load", name: "Page load", color: "var(--violet)" },
        { key: "ms", name: "Response time", color: "var(--cyan)" },
      ]
  const isDay = data.end - data.start <= 86400000
  const tick = (n: number) =>
    new Date(n).toLocaleString(
      "en-GB",
      isDay ? { hour: "2-digit", minute: "2-digit" } : { month: "short", day: "numeric" },
    )
  const ticks = Array.from({ length: 7 }, (_, i) => data.start + ((data.end - data.start) * i) / 6)
  const sparse = rows.filter((x) => x.count).length < 12
  return (
    <div className="panel chart-card">
      <Header title={uptime ? "Uptime history" : "Response time"}>
        {!site && (
          <Select aria-label="Chart website" value={selected} onChange={(e) => choose(e.target.value)}>
            <option value="">All websites</option>
            {data.sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        )}
      </Header>
      <div className="row legend">
        {lines.map((line) => (
          <button
            key={line.key}
            aria-pressed={hidden !== line.key}
            className={hidden === line.key ? "opacity-40" : ""}
            onClick={() => !uptime && setHidden(hidden === line.key ? "" : line.key)}
            disabled={uptime}
          >
            <i style={{ background: line.color }} />
            {line.name}
          </button>
        ))}
      </div>
      {rows.some((x) => (uptime ? x.count : x.ms !== null)) ? (
        <div className="plot">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart data={rows} margin={{ top: 8, left: 0, right: 20, bottom: 0 }}>
              <defs>
                {lines.map((l) => (
                  <linearGradient x1="0" x2="0" y1="0" y2="1" id={id + l.key} key={l.key}>
                    <stop stopColor={l.color} stopOpacity={0.32} />
                    <stop offset="1" stopColor={l.color} stopOpacity={0.02} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid stroke="var(--grid)" vertical={false} strokeDasharray="3 4" />
              <XAxis
                type="number"
                dataKey="at"
                domain={[data.start, data.end]}
                ticks={ticks}
                tickFormatter={tick}
                minTickGap={18}
                tickMargin={10}
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: "var(--muted)" }}
              />
              <YAxis
                width={58}
                domain={uptime ? [0, 100] : [0, "auto"]}
                tickFormatter={(n) => n + (uptime ? "%" : " ms")}
                axisLine={false}
                tickLine={false}
                tickMargin={9}
                tick={{ fontSize: 11, fill: "var(--muted)" }}
              />
              <Tooltip
                contentStyle={{
                  background: "var(--panel)",
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  boxShadow: "0 6px 25px #0004",
                }}
                labelFormatter={(n) => dateTime(Number(n))}
                formatter={(v) => (uptime ? pct(Number(v)) : millis(Number(v)))}
                cursor={{ stroke: "var(--muted)", strokeDasharray: "4 4" }}
              />
              {lines.map((l) => (
                <Area
                  key={l.key}
                  dataKey={l.key}
                  hide={hidden === l.key}
                  name={l.name}
                  stroke={l.color}
                  fill={"url(#" + id + l.key + ")"}
                  strokeWidth={2.2}
                  type="monotone"
                  dot={sparse ? { r: 3 } : false}
                  activeDot={{ r: 4, stroke: "var(--panel)", strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <Empty title="No samples in this period" description="A completed check will appear here." />
      )}
    </div>
  )
}
export function Gauge({ sites }: { sites: Website[] }) {
  const h = health(sites)
  const score = h.score ?? 0
  const id = useId().replace(/:/g, "")
  return (
    <section className="panel gauge">
      <Header title="Infrastructure health">
        <span
          tabIndex={0}
          title="Online sites earn one point, degraded sites half. Paused and pending sites are excluded."
          className="muted"
        >
          <Info size={16} />
        </span>
      </Header>
      <div className="dial">
        <svg viewBox="0 0 240 134" aria-label={"Health score " + (h.score ?? "unavailable")}>
          <defs>
            <linearGradient id={id}>
              <stop stopColor="#8753ff" />
              <stop offset=".48" stopColor="#6d94ff" />
              <stop offset=".77" stopColor="#2bdaee" />
              <stop offset="1" stopColor="#39e6ac" />
            </linearGradient>
          </defs>
          <path
            d="M16 120 A104 104 0 0 1 224 120"
            stroke="var(--grid)"
            fill="none"
            strokeWidth="13"
            strokeLinecap="round"
          />
          {score > 0 && (
            <path
              d="M16 120 A104 104 0 0 1 224 120"
              stroke={"url(#" + id + ")"}
              fill="none"
              strokeWidth="13"
              pathLength="100"
              strokeDasharray={score + " 100"}
              strokeLinecap="round"
            />
          )}
          {Array.from({ length: 41 }, (_, i) => (
            <line
              key={i}
              stroke="var(--tick)"
              x1="31"
              x2={i % 5 === 0 ? "38" : "35"}
              y1="120"
              y2="120"
              transform={"rotate(" + i * 4.5 + " 120 120)"}
            />
          ))}
        </svg>
        <div>
          <strong>{h.score ?? "—"}</strong>
          <span> / 100</span>
          <p className={score >= 80 ? "green-text" : "muted"}>
            {h.score === null
              ? "No checks"
              : score >= 95
                ? "Excellent"
                : score >= 80
                  ? "Good"
                  : score >= 60
                    ? "Fair"
                    : "At risk"}
          </p>
        </div>
      </div>
      <div className="health-row">
        {(["online", "degraded", "offline"] as const).map((k) => (
          <div key={k}>
            <Status value={k} />
            <b>{h[k]}</b>
          </div>
        ))}
      </div>
    </section>
  )
}
export function Bars({ site }: { site: Website }) {
  const parts = Array.from({ length: 48 }, (_, i) =>
    site.history.filter((b) => Math.floor(b.slot / 2) === i),
  )
  return (
    <span className="bars" aria-label="Check history, oldest first">
      {parts.map((rows, i) => {
        const bad = rows.some((p) => p.down),
          slow = rows.some((p) => p.slow)
        return (
          <i
            key={i}
            className={!rows.length ? "none" : bad ? "offline" : slow ? "degraded" : "online"}
            title={rows.length ? pct(summarizeRows(rows)) + " uptime" : "No checks"}
          />
        )
      })}
    </span>
  )
}
function summarizeRows(rows: Website["history"]) {
  return 100 * (1 - rows.reduce((n, r) => n + r.down, 0) / rows.reduce((n, r) => n + r.count, 0))
}
export function SiteTable({
  c,
  sites,
  overview = false,
}: {
  c: Controls
  sites: Website[]
  overview?: boolean
}) {
  const { go, data } = c
  return (
    <section className="panel table-panel">
      <Header title={overview ? "Website monitors" : "Websites · " + sites.length}>
        {overview && (
          <button className="link row" onClick={() => go("websites")}>
            View all <ArrowRight size={14} />
          </button>
        )}
      </Header>
      {!sites.length ? (
        <Empty
          title={data.sites.length ? "No matching websites" : "No websites yet"}
          description="Add a website or change your filters."
        />
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Website</th>
                <th>Status</th>
                <th>Uptime</th>
                <th>Response</th>
                <th>Uptime history</th>
                <th>Last check</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {sites.map((s) => (
                <tr key={s.id} onClick={() => go("websites/" + s.id)} className="clickable">
                  <td>
                    <button className="row site-name">
                      <SiteIcon site={s} />
                      <span>
                        {new URL(s.url).hostname}
                        {!overview && (
                          <small>
                            {s.name} · {s.project}
                          </small>
                        )}
                      </span>
                    </button>
                  </td>
                  <td>
                    <Status value={!s.enabled ? "paused" : s.state} />
                  </td>
                  <td>{pct(s.stats.uptime)}</td>
                  <td>{millis(s.stats.ms)}</td>
                  <td>
                    <Bars site={s} />
                  </td>
                  <td className="muted">{elapsed(s.checkedAt, data.now)}</td>
                  <td>
                    <ChevronRight size={16} className="muted" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
