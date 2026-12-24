"use client"
import { useState } from "react"
import { toast } from "sonner"
import { Bell, CheckCheck, ExternalLink, Pencil, Trash2, Sparkles, ArrowUpRight } from "lucide-react"
import {
  Button,
  Submit,
  Empty,
  Header,
  Field,
  Select,
  dateTime,
  explain,
  post,
  type Controls,
} from "./ui"
import { Reports } from "./reports"

function Assistant({ c }: { c: Controls }) {
  const [website, choose] = useState(""),
    [question, ask] = useState(""),
    [waiting, wait] = useState(false)
  const [answers, update] = useState<
    { question: string; facts: string[]; answer: string; source: string }[]
  >([])
  async function send(q: string) {
    if (!q.trim() || waiting) return
    wait(true)
    try {
      const result = await post("ask", { id: website || undefined, question: q, days: c.days })
      update([{ ...result, question: q }, ...answers])
      ask("")
    } catch (e) {
      toast.error(explain(e))
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <div className="panel pad stack">
        <div className="spread wrap">
          <h2 className="row">
            <Sparkles className="accent" size={19} /> Operations assistant
          </h2>
          <Select aria-label="Analyze website" value={website} onChange={(e) => choose(e.target.value)}>
            <option value="">All websites</option>
            {c.data.sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </div>
        <p>
          {c.data.ai
            ? "Questions, website names and summary metrics are sent to the configured AI provider."
            : "Local analysis uses predefined rules. AI generation is off."}{" "}
          Analysis covers the last {c.days} day{c.days > 1 ? "s" : ""}.
        </p>
        <div className="row wrap">
          {["Summarize health", "Explain downtime", "Improve performance", "Review security"].map(
            (q) => (
              <Button key={q} variant="outline" size="sm" disabled={waiting} onClick={() => send(q)}>
                {q}
              </Button>
            ),
          )}
        </div>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault()
            void send(question)
          }}
        >
          <input
            placeholder="Ask about your monitors..."
            maxLength={500}
            required
            value={question}
            onChange={(e) => ask(e.target.value)}
          />
          <Submit busy={waiting}>
            Analyze <ArrowUpRight />
          </Submit>
        </form>
      </div>
      {answers.map((a, i) => (
        <section className="panel pad stack" key={i}>
          <h2>{a.question}</h2>
          <h3 className="green-text">
            {c.data.user.demo ? "Demo observations" : "Verified observations"}
          </h3>
          <ul>
            {a.facts.map((f, j) => (
              <li key={j}>{f}</li>
            ))}
          </ul>
          <h3 className="accent">{a.source}</h3>
          <p className="whitespace-pre-line">{a.answer}</p>
        </section>
      ))}
    </>
  )
}
export function Operations({ c, page }: { c: Controls; page: string }) {
  const {
    data: { user, alerts, pages, logs, members, smtp },
    open,
    go,
    mutate,
    busy,
  } = c
  const [unread, setUnread] = useState(false)
  if (page === "assistant") return <Assistant c={c} />
  if (page === "reports") return <Reports c={c} />
  if (page === "notifications")
    return (
      <>
        <div className="spread wrap">
          <label className="row">
            <input type="checkbox" checked={unread} onChange={(e) => setUnread(e.target.checked)} />{" "}
            Unread only
          </label>
          <Button
            variant="outline"
            disabled={!alerts.some((a) => !a.read) || busy}
            onClick={() => mutate("read", {}, "Marked all as read")}
          >
            <CheckCheck /> Mark all as read
          </Button>
        </div>
        <section className="panel">
          {!alerts.some((a) => !unread || !a.read) && <Empty title="You're all caught up" />}
          {alerts
            .filter((a) => !unread || !a.read)
            .map((a) => (
              <div className="list-row" key={a.id}>
                <Bell size={17} className={a.read ? "muted" : "accent"} />
                <span className="grow">
                  <b>{a.title}</b>
                  <small>
                    {dateTime(a.at)} · {a.severity} · Email {a.mail}
                  </small>
                </span>
                {!a.read && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => mutate("read", { id: a.id }, "Marked as read")}
                  >
                    Mark read
                  </Button>
                )}
              </div>
            ))}
        </section>
        <button className="link self-start" onClick={() => go("settings")}>
          Manage alert preferences →
        </button>
      </>
    )
  if (page === "status-pages")
    return pages.length ? (
      pages.map((p) => (
        <div className="panel pad spread wrap" key={p.id}>
          <span>
            <h2 style={{ borderLeft: "3px solid " + p.color, paddingLeft: 9 }}>{p.title}</h2>
            <p>
              /status/{p.slug} · {p.published ? "Published" : "Draft"} · {p.sites.length} websites
            </p>
          </span>
          <div className="row">
            {p.published && (
              <Button variant="outline" asChild>
                <a href={"/status/" + p.slug} target="_blank" rel="noreferrer">
                  <ExternalLink /> View
                </a>
              </Button>
            )}
            <Button variant="outline" onClick={() => open({ kind: "page", id: p.id })}>
              <Pencil /> Edit
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Delete"
              onClick={() => open({ kind: "delete-page", id: p.id })}
            >
              <Trash2 />
            </Button>
          </div>
        </div>
      ))
    ) : (
      <Empty
        title="Share service health"
        description="Publish selected websites, uptime and incidents on a branded page."
      />
    )
  if (page === "settings")
    return (
      <>
        {smtp && !user.emailVerified && (
          <form
            className="panel pad stack"
            onSubmit={(e) => {
              e.preventDefault()
              void mutate(
                "email-confirm",
                Object.fromEntries(new FormData(e.currentTarget)),
                "Email verified",
              )
            }}
          >
            <h2>Verify email for notifications</h2>
            <p>Confirm {user.email} before enabling email alerts. Codes expire after 15 minutes.</p>
            <div className="row wrap">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => mutate("email-code", {}, "Check your inbox for a confirmation code")}
              >
                Send code
              </Button>
              <input
                className="max-w-64"
                name="code"
                required
                placeholder="Confirmation code"
                aria-label="Confirmation code"
                autoComplete="one-time-code"
              />
              <Submit busy={busy}>Verify</Submit>
            </div>
          </form>
        )}
        <form
          className="panel pad stack"
          onSubmit={(e) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            void mutate(
              "profile",
              {
                name: f.get("name"),
                emailAlerts: f.has("emailAlerts"),
                expiryDays: Number(f.get("expiryDays")),
              },
              "Preferences saved",
            )
          }}
        >
          <h2>Profile & notifications</h2>
          <div className="two">
            <Field label="Full name">
              <input name="name" required defaultValue={user.name} maxLength={60} />
            </Field>
            <Field label="Email">
              <input disabled value={user.demo ? "Demo account" : user.email} />
            </Field>
          </div>
          <Field label="Certificate and domain warning (days)">
            <input
              type="number"
              name="expiryDays"
              required
              defaultValue={user.expiryDays}
              min={1}
              max={120}
            />
          </Field>
          <label className="row">
            <input
              name="emailAlerts"
              type="checkbox"
              disabled={!smtp || !user.emailVerified}
              defaultChecked={user.emailAlerts && user.emailVerified && smtp}
            />{" "}
            Email me about incidents and recoveries
          </label>
          <p>
            {!smtp &&
              (user.demo
                ? "Email delivery is disabled for demo accounts. "
                : "Configure SMTP and a sender address to enable delivery. ")}
            In-app alerts are always enabled. Set response thresholds per website.
          </p>
          <div>
            <Submit busy={busy}>Save preferences</Submit>
          </div>
        </form>
        {!user.demo && (
          <form
            className="panel pad stack"
            onSubmit={async (e) => {
              e.preventDefault()
              const form = e.currentTarget
              if (await mutate("password", Object.fromEntries(new FormData(form)), "Password changed"))
                form.reset()
            }}
          >
            <h2>Change password</h2>
            <div className="two">
              <Field label="Current password">
                <input type="password" name="old" autoComplete="current-password" required />
              </Field>
              <Field label="New password">
                <input
                  type="password"
                  autoComplete="new-password"
                  name="password"
                  minLength={10}
                  maxLength={128}
                  required
                />
              </Field>
            </div>
            <div>
              <Submit busy={busy}>Change password</Submit>
            </div>
          </form>
        )}
        <section className="panel">
          <Header title="Account activity" />
          {logs.map((l) => (
            <div key={l.id} className="list-row spread">
              <span>{l.action}</span>
              <small>{dateTime(l.at)}</small>
            </div>
          ))}
        </section>
      </>
    )
  if (page === "admin" && user.role === "ADMIN")
    return (
      <section className="panel">
        <Header title="User access" />
        {members.map((m) => (
          <div className="list-row wrap" key={m.id}>
            <span className="grow">
              <b>{m.name}</b>
              <small>
                {m.email} · {m.role} · {m._count.sites} websites · {m.disabled ? "Disabled" : "Enabled"}
              </small>
            </span>
            {user.id !== m.id && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    mutate(
                      "admin",
                      { id: m.id, role: m.role === "ADMIN" ? "USER" : "ADMIN", disabled: m.disabled },
                      "Role changed",
                    )
                  }
                >
                  {m.role === "ADMIN" ? "Make user" : "Make admin"}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    mutate("admin", { id: m.id, role: m.role, disabled: !m.disabled }, "Access updated")
                  }
                >
                  {m.disabled ? "Enable" : "Disable"}
                </Button>
              </>
            )}
          </div>
        ))}
      </section>
    )
  return (
    <Empty title="Page unavailable">
      <Button onClick={() => go("overview")}>Overview</Button>
    </Empty>
  )
}
