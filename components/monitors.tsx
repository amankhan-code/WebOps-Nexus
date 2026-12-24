"use client"
import { useState } from "react"
import {
  ChevronRight,
  Plus,
  CalendarPlus,
  Pause,
  Play,
  Trash2,
  Pencil,
  RefreshCw,
  Check,
  Minus,
  ArrowLeft,
} from "lucide-react"
import {
  type Controls,
  type Popup,
  Button,
  Submit,
  Modal,
  Select,
  Header,
  Field,
  SiteIcon,
  Status,
  Empty,
  dateTime,
  elapsed,
} from "./ui"
import { Chart, SiteTable } from "./charts"
import type { Website, Ticket } from "@/lib/snapshot"
import { millis, pct, risk } from "@/lib/analytics"

const headers = [
  "strict-transport-security",
  "content-security-policy",
  "x-content-type-options",
  "x-frame-options",
  "referrer-policy",
  "permissions-policy",
]
const advice = [
  "Enable HSTS after confirming HTTPS coverage.",
  "Test a Content Security Policy in report-only mode.",
  "Use nosniff to prevent MIME guessing.",
  "Review framing rules or CSP frame-ancestors.",
  "Set a referrer policy appropriate to your site.",
  "Limit browser features to trusted origins.",
]
const label = (c: Controls, id: string) => c.data.sites.find((s) => s.id === id)?.name
export function IncidentList({
  c,
  items,
  recent = false,
}: {
  c: Controls
  items: Ticket[]
  recent?: boolean
}) {
  return (
    <section className="panel">
      <Header title={recent ? "Recent incidents" : "Incident history"}>
        {recent && (
          <button className="link" onClick={() => c.go("incidents")}>
            View all →
          </button>
        )}
      </Header>
      {!items.length ? (
        <Empty title="No incidents to show" />
      ) : (
        items.map((t) => (
          <button key={t.id} className="list-row" onClick={() => c.open({ kind: "incident", id: t.id })}>
            <Status value={t.severity} />
            <span className="grow">
              <b>{t.title}</b>
              <small>
                {label(c, t.siteId)} · {dateTime(t.started)}
              </small>
            </span>
            <Status value={t.stage} />
            <ChevronRight size={16} />
          </button>
        ))
      )}
    </section>
  )
}
function Windows({ c, id }: { c: Controls; id?: string }) {
  const rows = c.data.sites
    .filter((s) => !id || s.id === id)
    .flatMap((s) => s.windows)
    .filter((w) => Date.parse(w.end) > c.data.now)
  return (
    <section className="panel">
      <Header title="Maintenance">
        <Button size="sm" variant="outline" onClick={() => c.open({ kind: "schedule", id })}>
          <CalendarPlus /> Schedule
        </Button>
      </Header>
      {!rows.length ? (
        <p className="px-5 pb-5">No upcoming maintenance.</p>
      ) : (
        rows.map((w) => (
          <div className="list-row" key={w.id}>
            <span className="grow">
              <b>
                {w.title} · {label(c, w.siteId)}
              </b>
              <small>
                {dateTime(w.start)} – {dateTime(w.end)}
              </small>
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => c.mutate("cancel", { id: w.id }, "Window cancelled")}
            >
              Cancel
            </Button>
          </div>
        ))
      )}
    </section>
  )
}
function Security({ c, site: s }: { c: Controls; site: Website }) {
  const value = risk(s, c.data.now)
  const expiry = (t: string | null) => (t ? new Date(t).toLocaleDateString() : "Unknown")
  return (
    <details className="panel disclosure">
      <summary className="list-row">
        <SiteIcon site={s} />
        <span className="grow">
          <b>{s.name}</b>
          <small>
            {s.hasResponse ? (s.secure ? "HTTPS validated" : "HTTP only") : "No response recorded"} · TLS
            expiry {expiry(s.sslUntil)} · Domain expiry {expiry(s.domainUntil)}
          </small>
        </span>
        <span>Risk {value === null ? "—" : value + "/100"}</span>
        <ChevronRight size={16} />
      </summary>
      <div className="p-5 pt-0 stack">
        {s.hasResponse ? (
          <>
            {!s.secure && <p className="red-text">Use HTTPS to protect data in transit.</p>}
            {headers.map((h, i) => (
              <div className="row wrap" key={h}>
                {s.headers.includes(h) ? (
                  <Check className="green-text" size={16} />
                ) : (
                  <Minus className="red-text" size={16} />
                )}
                <code>{h}</code>
                {!s.headers.includes(h) && <p>{advice[i]}</p>}
              </div>
            ))}
            <p>
              Presence checks from the last HTTP response. Header values and policy strength require
              separate review.
            </p>
          </>
        ) : (
          <p>Waiting for a successful connection.</p>
        )}
        <button className="link self-start" onClick={() => c.go("websites/" + s.id)}>
          Open monitor →
        </button>
      </div>
    </details>
  )
}
function SiteDetails({ c, s }: { c: Controls; s: Website }) {
  const { open, go, mutate, busy } = c
  const id = s.id
  return (
    <>
      <div className="spread wrap">
        <button className="link row" onClick={() => go("websites")}>
          <ArrowLeft size={15} /> All websites
        </button>
        <div className="row wrap">
          {!s.demo && s.enabled && (
            <Button disabled={busy || s.busy} onClick={() => mutate("check", { id }, "Check completed")}>
              <RefreshCw /> Check now
            </Button>
          )}
          <Button variant="outline" onClick={() => open({ kind: "site", id })}>
            <Pencil /> Edit
          </Button>
          <Button
            variant="outline"
            onClick={() => mutate("toggle", { id }, s.enabled ? "Paused" : "Resumed")}
          >
            {s.enabled ? <Pause /> : <Play />}
            {s.enabled ? "Pause" : "Resume"}
          </Button>
          <Button
            aria-label="Remove website"
            title="Remove website"
            size="icon"
            variant="outline"
            onClick={() => open({ kind: "remove", id })}
          >
            <Trash2 />
          </Button>
        </div>
      </div>
      <div className="panel pad stack">
        <div className="spread wrap">
          <h2 className="break-all">{s.url}</h2>
          <Status value={s.enabled ? s.state : "paused"} />
        </div>
        <p>
          {s.project} · Every {s.interval / 60} min · Slow above {s.threshold} ms · Last check{" "}
          {elapsed(s.checkedAt, c.data.now)}
        </p>
        {!s.verified && !s.demo && (
          <details className="notice">
            <summary className="cursor-pointer">Verify ownership (optional)</summary>
            <div className="stack mt-4">
              <p>
                Checks already run without this. Verifying a site you manage unlocks checks every minute.
                Use either option, then keep it in place.
              </p>
              <p>
                Option 1: publish a text file. Use this for shared hosts such as vercel.app, where you
                cannot edit DNS.
              </p>
              <code className="break-all">
                https://{new URL(s.url).hostname}/.well-known/webops-verification.txt
              </code>
              <p>File contents:</p>
              <code className="break-all">webops={s.challenge}</code>
              <p>Option 2: add a DNS TXT record on a domain you manage.</p>
              <code className="break-all">
                _webops.{new URL(s.url).hostname} = webops={s.challenge}
              </code>
              <Button
                disabled={busy || !s.enabled}
                onClick={() => mutate("verify", { id }, "Domain verified")}
              >
                Verify & check
              </Button>
            </div>
          </details>
        )}
        <div className="summary-grid">
          {[
            ["Uptime", pct(s.stats.uptime)],
            ["Response", millis(s.stats.ms)],
            ["Document load", millis(s.stats.load)],
            ["Performance", s.stats.score === null ? "—" : s.stats.score + "/100"],
          ].map(([k, v]) => (
            <div key={k}>
              <p>{k}</p>
              <strong>{v}</strong>
            </div>
          ))}
        </div>
      </div>
      <Chart data={c.data} site={s} />
      <Security c={c} site={s} />
      <Windows c={c} id={id} />
      <IncidentList
        c={c}
        items={c.data.incidents.filter(
          (i) => i.siteId === s.id && (!i.ended || Date.parse(i.ended) >= c.data.start),
        )}
      />
      <div className="panel">
        <Header title="Latest checks" />
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {["Checked at", "State", "HTTP", "Response", "Document load", "Error"].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.checks.map((r) => (
                <tr key={r.at}>
                  <td>{dateTime(r.at)}</td>
                  <td>
                    <Status value={r.state} />
                  </td>
                  <td>{r.code || "—"}</td>
                  <td>{millis(r.ms)}</td>
                  <td>{millis(r.loadMs)}</td>
                  <td>{r.error || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
export function MonitorViews({ c, page, id }: { c: Controls; page: string; id?: string }) {
  const [search, find] = useState(""),
    [project, group] = useState(""),
    [state, filter] = useState("")
  const { sites, incidents } = c.data
  const selected = sites.find((s) => s.id === id)
  const matching = sites.filter(
    (s) =>
      (!project || s.project === project) &&
      [s.url, s.name, s.project].join(" ").toLowerCase().includes(search.toLowerCase()) &&
      (!state || (s.enabled ? s.state : "paused") === state),
  )
  if (id) return selected ? <SiteDetails c={c} s={selected} /> : <Empty title="Website not found" />
  if (page === "incidents")
    return (
      <>
        <div className="row">
          <Select value={state} aria-label="Incident status" onChange={(e) => filter(e.target.value)}>
            <option value="">All statuses</option>
            {["open", "investigating", "resolved"].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </Select>
        </div>
        <IncidentList
          c={c}
          items={incidents.filter(
            (i) => (!state || state === i.stage) && (!i.ended || Date.parse(i.ended) >= c.data.start),
          )}
        />
        <Windows c={c} />
      </>
    )
  if (!sites.length)
    return (
      <Empty
        title="Start monitoring your first website"
        description="Connect a website you own or have permission to monitor."
      >
        <Button onClick={() => c.open({ kind: "site" })}>
          <Plus /> Add website
        </Button>
      </Empty>
    )
  if (page === "security")
    return (
      <>
        <p>Review TLS, domain expiry and security headers. Lower risk scores are better.</p>
        {sites.map((s) => (
          <Security c={c} site={s} key={s.id} />
        ))}
      </>
    )
  if (page === "performance")
    return (
      <>
        <Chart data={c.data} />
        <section className="panel">
          <Header title="Performance scores" />
          {sites.map((s) => (
            <button className="list-row" key={s.id} onClick={() => c.go("websites/" + s.id)}>
              <SiteIcon site={s} />
              <span className="grow">
                <b>
                  {s.name} · {millis(s.stats.ms)} response · {millis(s.stats.load)} load
                </b>
                <small>
                  {!s.stats.count
                    ? "Waiting for checks"
                    : s.stats.down
                      ? "Review failed HTTP requests before tuning latency."
                      : s.stats.slow
                        ? "Investigate origin caching and slow database queries."
                        : s.stats.load && s.stats.load > 1000
                          ? "Reduce initial document size and enable compression."
                          : "Within threshold. Track changes after deployments."}
                </small>
              </span>
              <b>{s.stats.score === null ? "—" : s.stats.score + "/100"}</b>
              <ChevronRight size={16} />
            </button>
          ))}
        </section>
        <p>
          Page load measures the initial HTTP document only, up to 2 MiB. Scripts, assets and browser
          rendering are excluded.
        </p>
      </>
    )
  return (
    <>
      {page === "uptime" ? (
        <Chart data={c.data} uptime />
      ) : (
        <div className="filters row wrap">
          <input
            aria-label="Search websites"
            placeholder="Search websites..."
            value={search}
            onChange={(e) => find(e.target.value)}
          />
          <Select aria-label="Project" value={project} onChange={(e) => group(e.target.value)}>
            <option value="">All projects</option>
            {[...new Set(sites.map((s) => s.project))].map((p) => (
              <option key={p}>{p}</option>
            ))}
          </Select>
          <Select aria-label="Website status" value={state} onChange={(e) => filter(e.target.value)}>
            <option value="">All statuses</option>
            {["online", "offline", "degraded", "pending", "paused"].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </Select>
        </div>
      )}
      <SiteTable c={c} sites={matching} />
      {page === "uptime" && (
        <Button className="self-start" variant="outline" onClick={() => c.go("reports")}>
          Download reports →
        </Button>
      )}
    </>
  )
}

export function Dialogs({ c, popup }: { c: Controls; popup: Popup }) {
  const { data, busy, mutate, go } = c
  const { id, kind } = popup,
    close = () => c.open(null)
  const s = data.sites.find((x) => x.id === id),
    incident = data.incidents.find((x) => x.id === id),
    page = data.pages.find((x) => x.id === id)
  const [err, setErr] = useState("")
  const edit = !!id
  const title =
    kind === "site"
      ? edit
        ? "Edit website"
        : "Add website"
      : kind === "schedule"
        ? "Schedule maintenance"
        : kind === "incident"
          ? "Incident timeline"
          : kind === "page"
            ? edit
              ? "Edit status page"
              : "New status page"
            : kind === "remove"
              ? "Remove website?"
              : "Delete status page?"
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget),
      fields = Object.fromEntries(fd)
    let body: Record<string, unknown> = { ...fields, id }
    if (kind === "site")
      body = {
        ...body,
        threshold: Number(fields.threshold),
        interval: Number(fields.interval),
        authorized: !!fields.authorized,
      }
    if (kind === "schedule")
      body = {
        ...body,
        id: fields.website,
        start: new Date(String(fields.start)),
        end: new Date(String(fields.end)),
      }
    if (kind === "page") body = { ...body, published: !!fields.published, sites: fd.getAll("sites") }
    if (
      !(await mutate(
        kind,
        body,
        kind === "remove"
          ? "Website removed"
          : kind === "delete-page"
            ? "Page deleted"
            : "Changes saved",
      ))
    ) {
      setErr("Review the notification and try again.")
      return
    }
    close()
    if (kind === "remove" || (kind === "site" && !edit)) go("websites")
  }
  if (kind === "site" && !s && data.user.demo)
    return (
      <Modal title={title} close={close}>
        <div className="stack">
          <p>
            Demo data is isolated from live monitoring. Create an account to add your own authorized
            website.
          </p>
          <Button onClick={() => go("register")}>Create account</Button>
          <Button variant="outline" onClick={() => go("login")}>
            Log in
          </Button>
        </div>
      </Modal>
    )
  return (
    <Modal title={title} close={close}>
      <form className="stack" onSubmit={submit}>
        {kind === "site" && (
          <>
            <Field label="Website name">
              <input
                name="name"
                required
                defaultValue={s?.name}
                placeholder="Storefront"
                maxLength={80}
              />
            </Field>
            <Field label="Website URL">
              <input
                type="url"
                name="url"
                readOnly={edit}
                defaultValue={s?.url}
                required
                placeholder="https://example.com"
              />
            </Field>
            <Field label="Project">
              <input name="project" required defaultValue={s?.project || "Production"} maxLength={80} />
            </Field>
            <div className="two">
              <Field label="Check interval">
                <Select
                  name="interval"
                  defaultValue={
                    s && !s.verified && !s.demo && !data.localPreview
                      ? Math.max(s.interval, 300)
                      : (s?.interval ?? 300)
                  }
                >
                  {(s?.verified || s?.demo || data.localPreview
                    ? [1, 5, 15, 30, 60]
                    : [5, 15, 30, 60]
                  ).map((t) => (
                    <option key={t} value={t * 60}>
                      {t} min
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Slow above (ms)">
                <input
                  type="number"
                  name="threshold"
                  min={100}
                  max={30000}
                  required
                  defaultValue={s?.threshold ?? 1000}
                />
              </Field>
            </div>
            <label className="row">
              <input type="checkbox" name="authorized" required defaultChecked={edit} />
              {s?.demo
                ? "I understand this is a demo monitor."
                : "I understand this site will receive regular automated requests."}
            </label>
            {!edit && !data.localPreview && (
              <p>The first check runs as soon as you save. One minute checks need verified ownership.</p>
            )}
          </>
        )}
        {kind === "remove" && (
          <p>
            This permanently deletes {s?.name}, its checks, maintenance windows and incident history.
          </p>
        )}
        {kind === "delete-page" && <p>The public link to {page?.title} will stop working.</p>}
        {kind === "incident" && incident && (
          <>
            <h3>
              {incident.title} · {label(c, incident.siteId)}
            </h3>
            {incident.events.map((event) => (
              <div className="timeline" key={event.id}>
                <small>{dateTime(event.at)}</small>
                <p>{event.message}</p>
              </div>
            ))}
            <Field label="Status">
              <Select name="stage" defaultValue={incident.stage}>
                <option value="open">Open</option>
                <option value="investigating">Investigating</option>
                <option value="resolved">Resolved</option>
              </Select>
            </Field>
            <Field label="Internal note">
              <textarea name="note" maxLength={400} />
            </Field>
          </>
        )}
        {kind === "schedule" && (
          <>
            <Field label="Website">
              <Select required name="website" defaultValue={id}>
                {data.sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Maintenance title">
              <input required name="title" maxLength={80} />
            </Field>
            <Field label="Start · local time">
              <input type="datetime-local" name="start" required />
            </Field>
            <Field label="End · local time">
              <input type="datetime-local" name="end" required />
            </Field>
            <p>
              Availability checks continue. New incidents and notifications are suppressed during
              maintenance.
            </p>
          </>
        )}
        {kind === "page" && (
          <>
            <Field label="Brand or page title">
              <input required name="title" maxLength={80} defaultValue={page?.title} />
            </Field>
            <Field label="Public address · /status/">
              <input
                name="slug"
                required
                placeholder="my-company"
                defaultValue={page?.slug}
                pattern="[a-z0-9][a-z0-9\-]{1,58}[a-z0-9]"
              />
            </Field>
            <Field label="Brand color">
              <input type="color" name="color" defaultValue={page?.color || "#9574ff"} />
            </Field>
            <b>Visible websites</b>
            <div className="checklist">
              {data.sites.map((s) => (
                <label className="row" key={s.id}>
                  <input
                    type="checkbox"
                    name="sites"
                    defaultChecked={page?.sites.some((p) => p.id === s.id)}
                    value={s.id}
                  />
                  {s.name}
                </label>
              ))}
            </div>
            <label className="row">
              <input type="checkbox" name="published" defaultChecked={page?.published} /> Publish names,
              status, incidents and maintenance
            </label>
          </>
        )}
        {err && <p className="red-text">{err}</p>}
        <div className="row justify-end">
          <Button type="button" variant="ghost" onClick={close}>
            Cancel
          </Button>
          {kind === "delete-page" || kind === "remove" ? (
            <Button type="submit" disabled={busy} variant="danger">
              Delete
            </Button>
          ) : (
            <Submit busy={busy}>
              {kind === "site" && !edit
                ? "Add website"
                : kind === "schedule"
                  ? "Schedule"
                  : "Save changes"}
            </Submit>
          )}
        </div>
      </form>
    </Modal>
  )
}
