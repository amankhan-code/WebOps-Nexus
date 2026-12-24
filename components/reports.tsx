"use client"
import { useState } from "react"
import { toast } from "sonner"
import { Download } from "lucide-react"
import type { Workspace } from "@/lib/snapshot"
import { millis, pct } from "@/lib/analytics"
import { Field, Button, Period, Header, explain, dateTime, type Controls } from "./ui"

function download(bytes: BlobPart, type: string, ext: string) {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(new Blob([bytes], { type }))
  link.download = "nexus-health." + ext
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}
const day = (n: number) => new Date(n).toISOString().slice(0, 10)
function rows(d: Workspace) {
  return [
    ["Website", "Checks", "Uptime", "Previous", "Response", "Previous", "Page load"],
    ...d.sites.map((s) => [
      s.name,
      String(s.stats.count),
      pct(s.stats.uptime),
      pct(s.previous.uptime),
      millis(s.stats.ms),
      millis(s.previous.ms),
      millis(s.stats.load),
    ]),
  ]
}
export function Reports({ c }: { c: Controls }) {
  const [custom, setRange] = useState<Workspace | null>(null)
  const d = custom || c.data
  const [from, setFrom] = useState(day(d.start)),
    [to, setTo] = useState(day(d.end))
  const [busy, working] = useState(false)
  async function apply() {
    working(true)
    try {
      const start = Date.parse(from),
        end = Date.parse(to) + 86400000
      if (!from || !to || end <= start || end - start > 31 * 86400000)
        throw Error("Choose up to 31 calendar days.")
      const r = await fetch("/api/workspace?start=" + start + "&end=" + end)
      const data = await r.json()
      if (!r.ok) throw Error(data.error)
      setRange(data)
    } catch (e) {
      toast.error(explain(e))
    } finally {
      working(false)
    }
  }
  const tickets = d.incidents.filter(
    (i) => Date.parse(i.started) < d.end && (!i.ended || Date.parse(i.ended) >= d.start),
  )
  const title =
    (d.user.demo ? "DEMO DATA | " : "") +
    "WebOps Nexus | " +
    new Date(d.start).toISOString() +
    " - " +
    new Date(d.end).toISOString()
  const incidentRows = [
    ["Incidents", "Website", "Start", "End", "Severity", "Status"],
    ...tickets.map((t) => [
      t.title,
      d.sites.find((s) => s.id === t.siteId)?.name || "",
      t.started,
      t.ended || "",
      t.severity,
      t.stage,
    ]),
  ]
  const csv = () =>
    download(
      [[title], ...rows(d), [], ...incidentRows]
        .map((row) =>
          row
            .map((v) => '"' + (/^[=+@\-\t\r]/.test(v) ? "'" : "") + v.replaceAll('"', '""') + '"')
            .join(","),
        )
        .join("\r\n"),
      "text/csv",
      "csv",
    )
  async function pdf() {
    try {
      const { healthPDF } = await import("@/lib/pdf")
      download(new Uint8Array(await healthPDF(d, rows(d), incidentRows)), "application/pdf", "pdf")
    } catch (e) {
      toast.error(explain(e))
    }
  }
  return (
    <>
      <div className="panel pad stack">
        <div className="spread wrap">
          <h2>{custom ? "Custom report" : "Rolling report"}</h2>
          <div className="row">
            {custom && (
              <button className="link" onClick={() => setRange(null)}>
                Clear range
              </button>
            )}
            <Period
              days={c.days}
              set={(n) => {
                setRange(null)
                c.setDays(n)
              }}
            />
          </div>
        </div>
        <div className="row wrap dates">
          <Field label="From (UTC)">
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label="Through (UTC)">
            <input
              type="date"
              value={to}
              max={day(c.data.now)}
              onChange={(e) => setTo(e.target.value)}
            />
          </Field>
          <Button disabled={busy} variant="outline" onClick={apply}>
            Apply dates
          </Button>
        </div>
        <p>
          {dateTime(d.start)} – {dateTime(d.end)} local time · Compared with the preceding period of
          equal length.
        </p>
        <div className="row">
          <Button onClick={pdf}>
            <Download /> PDF
          </Button>
          <Button variant="outline" onClick={csv}>
            <Download /> CSV
          </Button>
        </div>
      </div>
      <section className="panel">
        <Header title="Website health" />
        <div className="scroll">
          <table>
            <tbody>
              {rows(d).map((r, i) => (
                <tr key={i}>{r.map((v, j) => (i ? <td key={j}>{v}</td> : <th key={j}>{v}</th>))}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel">
        <Header title={"Incidents · " + tickets.length} />
        {tickets.map((t) => (
          <div className="list-row spread" key={t.id}>
            <b>{t.title}</b>
            <span>
              {dateTime(t.started)} · {t.stage}
            </span>
          </div>
        ))}
      </section>
    </>
  )
}
