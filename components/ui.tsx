"use client"
import * as React from "react"
import * as Dialog from "@radix-ui/react-dialog"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import {
  X,
  ChevronDown,
  ArrowRight,
  Activity,
  Globe2,
  ShieldCheck,
  CalendarDays,
  Check,
  TriangleAlert,
  LoaderCircle,
} from "lucide-react"
import { toast } from "sonner"
import type { Website, Workspace } from "@/lib/snapshot"

export const cn = (...values: ClassValue[]) => twMerge(clsx(values))
const variants = cva(
  "btn inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg transition-colors disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: { default: "primary", outline: "outline-btn", ghost: "ghost", danger: "danger" },
      size: { default: "regular", sm: "small", icon: "icon-btn" },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
)
export function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> & VariantProps<typeof variants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button"
  return <Comp className={cn(variants({ variant, size }), className)} {...props} />
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: React.ReactNode
  wide?: boolean
}) {
  return (
    <Dialog.Root open onOpenChange={(v) => !v && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content aria-describedby={undefined} className={cn("modal", wide && "wide")}>
          <div className="row spread mb-5">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close asChild>
              <Button aria-label="Close" variant="ghost" size="icon">
                <X />
              </Button>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="brand">
      <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden>
        <defs>
          <linearGradient id="fold" x2="0.9" y2="1">
            <stop stopColor="#c5afff" />
            <stop offset="1" stopColor="#8151ff" />
          </linearGradient>
          <linearGradient id="ribbon" x2="1" y2="0.5">
            <stop stopColor="#5433cb" />
            <stop offset="1" stopColor="#9776ff" />
          </linearGradient>
        </defs>
        <path fill="url(#fold)" d="M2 10Q2 8 4 7L11 3v23l-9 6zm23 0q0-2 2-3l7-4v22q0 2-2 3l-7 4z" />
        <path fill="url(#ribbon)" d="M11 3l14 14v15L11 18z" />
      </svg>
      {!compact && (
        <span>
          WebOps <b>Nexus</b>
        </span>
      )}
    </span>
  )
}
export function Status({ value }: { value: string }) {
  return (
    <span className={"status " + value}>
      <i />
      {value}
    </span>
  )
}
export function Select({ children, className, ...p }: React.ComponentProps<"select">) {
  return (
    <span className={cn("select", className)}>
      <select {...p}>{children}</select>
      <ChevronDown size={14} />
    </span>
  )
}
export function Period({ days, set }: { days: number; set: (n: number) => void }) {
  return (
    <div className="period">
      <CalendarDays size={16} />
      <Select aria-label="Time range" value={days} onChange={(e) => set(+e.target.value)}>
        {[1, 7, 30].map((n) => (
          <option key={n} value={n}>
            {n === 1 ? "Last 24 hours" : "Last " + n + " days"}
          </option>
        ))}
      </Select>
    </div>
  )
}
export function Empty({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children?: React.ReactNode
}) {
  return (
    <div className="empty">
      <Activity />
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {children}
    </div>
  )
}
export function Header({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="panel-head">
      <h2>{title}</h2>
      {children}
    </div>
  )
}
export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  )
}
export function Submit({ busy, children }: { busy: boolean; children: React.ReactNode }) {
  return (
    <Button type="submit" disabled={busy}>
      {busy && <LoaderCircle className="animate-spin" />}
      {children}
    </Button>
  )
}
export function elapsed(date: string | null, now: number) {
  if (!date) return "Never"
  const s = Math.max(0, Math.floor((now - Date.parse(date)) / 1000))
  return (
    (s < 60
      ? s + "s"
      : s < 3600
        ? Math.floor(s / 60) + "m"
        : s < 86400
          ? Math.floor(s / 3600) + "h"
          : Math.floor(s / 86400) + "d") + " ago"
  )
}
export const dateTime = (d: string | number) =>
  new Date(d).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
export function SiteIcon({ site }: { site: Website }) {
  const name = site.demo ? new URL(site.url).hostname : ""
  const marks: Record<string, React.ReactNode> = {
    "linear.app": <span className="linear-logo" />,
    "vercel.com": <span className="vercel-logo" />,
    "api.stripe.com": <b className="stripe-logo">s</b>,
    "notion.so": <b className="notion-logo">N</b>,
    "github.com": (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 1a11 11 0 0 0-3.5 21.4c.55.1.75-.2.75-.55v-2c-3 .65-3.7-1.3-3.7-1.3-.5-1.3-1.22-1.6-1.22-1.6-1-.7.08-.67.08-.67 1.1.08 1.7 1.12 1.7 1.12 1 1.66 2.56 1.18 3.2.9.1-.7.38-1.17.7-1.45-2.46-.28-5.04-1.23-5.04-5.45 0-1.2.42-2.19 1.13-2.95-.11-.28-.49-1.4.11-2.9 0 0 .93-.3 3.03 1.12a10 10 0 0 1 5.52 0c2.1-1.42 3.02-1.12 3.02-1.12.61 1.5.23 2.62.12 2.9.7.76 1.13 1.74 1.13 2.95 0 4.23-2.59 5.16-5.06 5.44.4.36.76 1.04.76 2.1v2.9c0 .35.19.66.76.55A11 11 0 0 0 12 1Z" />
      </svg>
    ),
  }
  return <span className="site-mark">{marks[name] || <Globe2 size={19} />}</span>
}
export async function post(kind: string, data: unknown = {}) {
  const r = await fetch("/api/" + kind, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  })
  const body = await r.json()
  if (!r.ok) throw new Error(body.error || "Request failed")
  return body
}
export const explain = (error: unknown) => (error instanceof Error ? error.message : "Unexpected error")
export type Popup = { kind: string; id?: string }
export type Controls = {
  data: Workspace
  go: (s: string) => void
  open: (p: Popup | null) => void
  mutate: (kind: string, fields: unknown, success: string) => Promise<boolean>
  busy: boolean
  days: number
  setDays: (n: number) => void
}
export function useMutation(refresh: () => Promise<void>) {
  const [busy, setBusy] = React.useState(false)
  const mutate = async (kind: string, fields: unknown, success: string) => {
    if (busy) return false
    setBusy(true)
    try {
      await post(kind, fields)
      await refresh()
      toast.success(success)
      return true
    } catch (e) {
      toast.error(explain(e))
      return false
    } finally {
      setBusy(false)
    }
  }
  return { mutate, busy }
}
export function Intro({
  page,
  go,
  preview,
  signedIn,
}: {
  signedIn: () => void
  page: string
  go: Controls["go"]
  preview: boolean
}) {
  const [busy, setBusy] = React.useState(false),
    [error, setError] = React.useState("")
  const signup = page === "register"
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setError("")
    try {
      await post(page, Object.fromEntries(new FormData(e.currentTarget)))
      signedIn()
    } catch (e) {
      setError(explain(e))
      setBusy(false)
    }
  }
  return (
    <main className="intro">
      <nav className="row spread">
        <button onClick={() => go("home")}>
          <Brand />
        </button>
        <div className="row">
          <Button variant="ghost" onClick={() => go("login")}>
            Log in
          </Button>
          <Button onClick={() => go("register")}>
            Get started <ArrowRight />
          </Button>
        </div>
      </nav>
      {page === "home" ? (
        <div className="hero">
          <div className="eyebrow">
            <Activity size={15} /> Website operations
          </div>
          <h1>
            Know when your
            <br />
            websites <em>need you.</em>
          </h1>
          <p>
            Track uptime, response times and security across your websites. Follow every incident from
            the first alert to recovery.
          </p>
          <div className="row justify-center flex-wrap">
            <Button onClick={() => go("register")}>
              Create account <ArrowRight />
            </Button>
            <Button variant="outline" onClick={() => go("overview")}>
              {preview ? "Open workspace" : "Go to dashboard"}
            </Button>
          </div>
          <div className="trio">
            {(
              [
                [Activity, "Monitor availability", "Follow HTTP and HTTPS checks over time."],
                [ShieldCheck, "Stay ahead of expiry", "Track certificates and response headers."],
                [TriangleAlert, "Manage incidents", "Investigate outages and publish updates."],
              ] as const
            ).map(([Icon, title, copy]) => (
              <article className="panel stack" key={title}>
                <Icon />
                <h2>{title}</h2>
                <p>{copy}</p>
              </article>
            ))}
          </div>
        </div>
      ) : (
        <form className="panel stack auth" onSubmit={submit}>
          <h1>{signup ? "Create your account" : "Welcome back"}</h1>
          {signup && (
            <Field label="Full name">
              <input required name="name" maxLength={60} autoComplete="name" />
            </Field>
          )}
          <Field label="Email address">
            <input name="email" type="email" required autoComplete="email" />
          </Field>
          <Field label="Password">
            <input
              name="password"
              required
              type="password"
              minLength={10}
              maxLength={128}
              placeholder="At least 10 characters"
              autoComplete={signup ? "new-password" : "current-password"}
            />
          </Field>
          {error && (
            <p className="red-text" role="alert">
              {error}
            </p>
          )}
          <Button asChild variant="outline">
            {/* OAuth start is an API redirect to Google, so it needs a full page load. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/api/google/start">Continue with Google</a>
          </Button>
          <Submit busy={busy}>
            {signup ? "Create account" : "Log in"} <Check />
          </Submit>
          <button
            type="button"
            className="link"
            onClick={() => {
              setError("")
              go(signup ? "login" : "register")
            }}
          >
            {signup ? "Already registered? Log in" : "New to Nexus? Create an account"}
          </button>
        </form>
      )}
    </main>
  )
}
