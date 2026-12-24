"use client"
import { useState, useEffect, useCallback, useRef } from "react"
import { motion } from "motion/react"
import {
  LayoutGrid,
  Globe2,
  Activity,
  Gauge,
  ShieldCheck,
  TriangleAlert,
  Sparkles,
  ChartNoAxesCombined,
  Radio,
  Bell,
  Settings2,
  ShieldUser,
  PanelLeft,
  Search,
  Sun,
  Moon,
  Plus,
  ChevronRight,
  ChevronsUpDown,
  Menu,
  ArrowRight,
  LogOut,
  CalendarPlus,
  X,
  RefreshCw,
  Settings,
} from "lucide-react"
import { Toaster, toast } from "sonner"
import type { Workspace } from "@/lib/snapshot"
import {
  Brand,
  Button,
  Modal,
  Period,
  Intro,
  Empty,
  post,
  explain,
  useMutation,
  cn,
  type Popup,
  type Controls,
} from "./ui"
import { Chart, Gauge as Health, Metrics, SiteTable } from "./charts"
import { MonitorViews, Dialogs, IncidentList } from "./monitors"
import { Operations } from "./operations"

const nav = [
  ["overview", "Overview", LayoutGrid],
  ["websites", "Websites", Globe2],
  ["uptime", "Uptime", Activity],
  ["performance", "Performance", Gauge],
  ["security", "Security", ShieldCheck],
  ["incidents", "Incidents", TriangleAlert],
  ["assistant", "AI Assistant", Sparkles],
  ["reports", "Reports", ChartNoAxesCombined],
  ["status-pages", "Status pages", Radio],
  ["notifications", "Notifications", Bell],
  ["admin", "Administration", ShieldUser],
  ["settings", "Settings", Settings],
] as const
function escPath(path: string, preview: boolean) {
  return path || (preview ? "overview" : "home")
}
let previewLogin: Promise<unknown> | undefined
export function Nexus({ initial, preview }: { initial: string; preview: boolean }) {
  const [path, setPath] = useState(initial),
    [data, setData] = useState<Workspace | null>(null)
  const [days, setDays] = useState(1),
    [popup, open] = useState<Popup | null>(null),
    [query, setQuery] = useState("")
  const [collapsed, collapse] = useState(false),
    [drawer, showDrawer] = useState(false),
    [light, setLight] = useState(false)
  const [error, setError] = useState(""),
    [refreshing, setRefreshing] = useState(false)
  const request = useRef(0)
  const [page, siteId] = path.split("/")
  const intro = ["home", "register", "login"].includes(page)
  const go = useCallback((to: string) => {
    history.pushState(null, "", "/" + to)
    open(null)
    showDrawer(false)
    setPath(to)
    window.scrollTo({ top: 0 })
  }, [])
  const refresh = useCallback(async () => {
    const idx = ++request.current
    try {
      const get = () => fetch("/api/workspace?days=" + days, { cache: "no-store" })
      let res = await get()
      let json = await res.json()
      if (json.anonymous && preview && location.pathname === "/") {
        await (previewLogin ??= post("demo").finally(() => {
          previewLogin = undefined
        }))
        res = await get()
        json = await res.json()
      }
      if (idx !== request.current) return
      if (res.status === 401) {
        setData(null)
        go("login")
        return
      }
      if (json.anonymous) {
        setData(null)
        go("login")
        return
      }
      if (!res.ok) throw new Error(json.error)
      if (idx === request.current) {
        setData(json)
        setError("")
      }
    } catch (e) {
      setError(explain(e))
    }
  }, [days, preview, go])
  const { busy, mutate } = useMutation(refresh)
  useEffect(() => {
    const init = window.setTimeout(() => {
      setLight(localStorage.theme === "light")
      collapse(localStorage.nav === "compact")
    }, 0)
    function back() {
      open(null)
      setPath(escPath(location.pathname.slice(1), preview))
    }
    const keyboard = (e: KeyboardEvent) => {
      if (e.key === "Escape") showDrawer(false)
      if (!intro && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setQuery("")
        open({ kind: "search" })
      }
    }
    window.addEventListener("popstate", back)
    window.addEventListener("keydown", keyboard)
    return () => {
      clearTimeout(init)
      window.removeEventListener("popstate", back)
      window.removeEventListener("keydown", keyboard)
    }
  }, [intro, preview])
  useEffect(() => {
    if (intro) return
    const init = setTimeout(refresh, 0)
    const timer = setInterval(() => {
      if (!document.hidden) void refresh()
    }, 20000)
    return () => {
      clearTimeout(init)
      clearInterval(timer)
    }
  }, [intro, refresh])
  const title = siteId
    ? data?.sites.find((s) => s.id === siteId)?.name
    : nav.find((n) => n[0] === page)?.[1]
  useEffect(() => {
    document.title = (title ? title + " · " : "") + "WebOps Nexus"
  }, [title])
  if (intro)
    return (
      <Intro
        key={page}
        go={go}
        signedIn={() => {
          setData(null)
          go("overview")
        }}
        page={page}
        preview={preview}
      />
    )
  if (!data)
    return (
      <div className="loading">
        {error ? (
          <Empty title="Workspace unavailable" description={error}>
            <Button onClick={refresh}>Retry</Button>
          </Empty>
        ) : (
          <>
            <Brand />
            <div className="skeleton" />
            <div className="skeleton tall" />
            <div className="skeleton tall" />
          </>
        )}
      </div>
    )
  const c: Controls = { data, go, open, mutate, busy, days, setDays }
  const active = data.incidents.filter((i) => !i.ended).length
  const unread = data.alerts.filter((a) => !a.read).length
  const items = nav.filter((n) => n[0] !== "admin" || data.user.role === "ADMIN")
  const links = (start: number, end: number) =>
    items.slice(start, end).map(([key, label, Icon]) => (
      <button
        key={key}
        onClick={() => go(key)}
        aria-label={label}
        aria-current={page === key ? "page" : undefined}
        title={label}
        className={cn("nav-item", page === key && "selected", key === "assistant" && "ai-item")}
      >
        <Icon />
        <span>{label}</span>
        {key === "incidents" && active > 0 && <b className="badge red">{active}</b>}
        {key === "notifications" && unread > 0 && <b className="badge">{unread}</b>}
      </button>
    ))
  const command = () => {
    setQuery("")
    open({ kind: "search" })
  }
  const add = () => open({ kind: "site" })
  const commands = [
    ...items.map(([key, label, Icon]) => ({ label, Icon, run: () => go(key) })),
    { label: "Add website", Icon: Plus, run: add },
    ...data.sites.map((s) => ({
      label: s.name + " · " + new URL(s.url).hostname,
      Icon: Globe2,
      run: () => go("websites/" + s.id),
    })),
  ].filter((s) => s.label.toLowerCase().includes(query.toLowerCase()))
  return (
    <div className={cn("app-shell", collapsed && "compact", drawer && "drawer", light && "light")}>
      <Toaster position="bottom-right" richColors theme={light ? "light" : "dark"} />
      {drawer && <button className="scrim" aria-label="Close menu" onClick={() => showDrawer(false)} />}
      <aside>
        <div className="brand-row">
          <button aria-label="WebOps Nexus home" onClick={() => go("home")}>
            <Brand />
          </button>
          <button className="mobile" onClick={() => showDrawer(false)}>
            <X />
          </button>
        </div>
        <div className="nav-body">
          <div className="nav-label">Workspace</div>
          {links(0, 6)}
          <div className="nav-label">Operations</div>
          {links(6, 10)}
          <div className="nav-spacer" />
          {links(10, items.length)}
        </div>
        <button className="account" onClick={() => open({ kind: "account" })} title="Account">
          <span className="avatar">
            {data.user.name
              .split(" ")
              .slice(0, 2)
              .map((n) => n[0])
              .join("")
              .toUpperCase()}
          </span>
          <span>
            <b>{data.user.name}</b>
            <small>
              {data.user.demo
                ? "Demo workspace"
                : data.user.role === "ADMIN"
                  ? "Administrator"
                  : "Personal workspace"}
            </small>
          </span>
          <ChevronsUpDown size={15} />
        </button>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <Button
            variant="ghost"
            size="icon"
            className="desktop"
            aria-label="Toggle sidebar"
            onClick={() => {
              localStorage.nav = collapsed ? "full" : "compact"
              collapse(!collapsed)
            }}
          >
            <PanelLeft />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="mobile"
            aria-label="Menu"
            onClick={() => showDrawer(true)}
          >
            <Menu />
          </Button>
          <span className="divider" />
          <div className="crumbs">
            <span>Workspace</span>
            <ChevronRight size={14} />
            <b>{title}</b>
          </div>
          <div className="flex-1" />
          <button className="search-key" onClick={command} aria-label="Search or jump to">
            <Search size={16} />
            <span>Search anything...</span>
            <kbd>Ctrl K</kbd>
          </button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Change theme"
            onClick={() => {
              localStorage.theme = light ? "dark" : "light"
              setLight(!light)
            }}
          >
            {light ? <Moon /> : <Sun />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label="Open notifications"
            onClick={() => go("notifications")}
          >
            <Bell />
            {!!unread && <i className="unread" />}
          </Button>
        </header>
        <main className="content">
          <div className="title-row">
            <div className="row">
              <h1>{title || "Page not found"}</h1>
              {data.user.demo ? (
                <button className="demo-pill" onClick={() => open({ kind: "account" })}>
                  Demo data
                </button>
              ) : (
                page === "overview" && (
                  <button
                    className="live"
                    disabled={refreshing}
                    onClick={async () => {
                      setRefreshing(true)
                      await refresh()
                      setRefreshing(false)
                    }}
                  >
                    <RefreshCw className={refreshing ? "animate-spin" : ""} size={13} /> Refresh
                  </button>
                )
              )}
            </div>
            <div className="row actions">
              {["overview", "websites", "uptime", "performance", "incidents"].includes(page) && (
                <Period days={days} set={setDays} />
              )}
              {["overview", "websites"].includes(page) && !siteId && (
                <Button onClick={add}>
                  <Plus /> Add website
                </Button>
              )}
              {page === "incidents" && (
                <Button onClick={() => open({ kind: "schedule" })}>
                  <CalendarPlus /> Schedule maintenance
                </Button>
              )}
              {page === "status-pages" && (
                <Button onClick={() => open({ kind: "page" })}>
                  <Plus /> New status page
                </Button>
              )}
            </div>
          </div>
          {error && (
            <div className="notice red-text" role="alert">
              {error}{" "}
              <button className="link" onClick={refresh}>
                Retry
              </button>
            </div>
          )}
          <motion.div
            key={path}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="flow"
          >
            {!data.user.demo &&
              data.sites.some(
                (s) =>
                  s.enabled &&
                  s.verified &&
                  (s.checkedAt
                    ? data.now - Date.parse(s.checkedAt) > s.interval * 2500
                    : data.now - Date.parse(s.createdAt) > 120000),
              ) && (
                <div className="notice">
                  Checks are overdue. Status reflects the last observation. Check the monitoring worker.
                </div>
              )}
            {page === "overview" ? (
              <>
                <Metrics {...c} />
                <div className="graph-row">
                  <Chart data={data} />
                  <Health sites={data.sites} />
                </div>
                <SiteTable c={c} sites={data.sites.slice(0, 5)} overview />
                <IncidentList
                  c={c}
                  items={data.incidents
                    .filter((i) => !i.ended || Date.parse(i.ended) >= data.start)
                    .slice(0, 4)}
                  recent
                />
              </>
            ) : ["websites", "uptime", "performance", "security", "incidents"].includes(page) ? (
              <MonitorViews c={c} page={page} id={siteId} />
            ) : (
              <Operations c={c} page={page} />
            )}
          </motion.div>
        </main>
      </div>
      {popup?.kind === "search" ? (
        <Modal title="Jump to" close={() => open(null)}>
          <input
            placeholder="Search pages, websites and actions"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") commands[0]?.run()
            }}
          />
          <div className="commands">
            {commands.map(({ Icon, run, label }, i) => (
              <button className="nav-item" key={i} onClick={run}>
                <Icon />
                {label}
              </button>
            ))}
            {!commands.length && <p>No results</p>}
          </div>
        </Modal>
      ) : popup?.kind === "account" ? (
        <Modal title="Account" close={() => open(null)}>
          <div className="stack">
            <h3>{data.user.name}</h3>
            {data.user.demo ? (
              <>
                <p>
                  This private preview contains simulated websites, checks and incidents. It expires
                  after seven days. Register for an empty workspace with real monitoring.
                </p>
                <Button onClick={() => go("register")}>
                  Create account <ArrowRight />
                </Button>
                <Button variant="outline" onClick={() => go("login")}>
                  Log in
                </Button>
              </>
            ) : (
              <p>{data.user.email}</p>
            )}
            <Button variant="outline" onClick={() => go("settings")}>
              <Settings2 /> Settings
            </Button>
            <Button
              variant="ghost"
              onClick={async () => {
                try {
                  await post("logout")
                  setData(null)
                  go("login")
                } catch (e) {
                  toast.error(explain(e))
                }
              }}
            >
              <LogOut /> Sign out
            </Button>
          </div>
        </Modal>
      ) : (
        popup && <Dialogs popup={popup} c={c} />
      )}
    </div>
  )
}
