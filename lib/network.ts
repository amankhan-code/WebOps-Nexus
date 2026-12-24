import { lookup, resolveTxt } from "node:dns/promises"
import http from "node:http"
import https from "node:https"
import { TLSSocket } from "node:tls"
import { isIP } from "node:net"
import ipaddr from "ipaddr.js"
import { getDomain } from "tldts"
import { Problem } from "./auth"

export const securityHeaders = [
  "strict-transport-security",
  "content-security-policy",
  "x-content-type-options",
  "x-frame-options",
  "referrer-policy",
  "permissions-policy",
]
export function publicIP(address: string) {
  if (!ipaddr.isValid(address)) return false
  const ip = ipaddr.parse(address)
  if (ip.range() !== "unicast") return false
  if (ip instanceof ipaddr.IPv6) {
    return (
      ip.match(ipaddr.parse("2000::") as ipaddr.IPv6, 3) &&
      !["2001::/23", "2001:db8::/32", "2002::/16", "3fff::/20"].some((net) =>
        ip.match(ipaddr.IPv6.parseCIDR(net)),
      )
    )
  }
  return !["192.0.0.0/24", "192.88.99.0/24", "168.63.129.16/32"].some((net) =>
    ip.match(ipaddr.IPv4.parseCIDR(net)),
  )
}
export function normalize(raw: string) {
  let u: URL
  try {
    u = new URL(raw.trim())
  } catch {
    throw new Problem("Enter a full URL beginning with https:// or http://.")
  }
  const name = u.hostname
  if (
    !["https:", "http:"].includes(u.protocol) ||
    u.port ||
    u.username ||
    u.password ||
    u.hash ||
    u.search ||
    isIP(name) ||
    name.length > 253 ||
    !name.includes(".") ||
    !name.split(".").every((s) => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(s)) ||
    /\.(localhost|internal|local|home|arpa|invalid|test|onion|example)$/.test(name)
  )
    throw new Problem(
      "Use a public domain and standard web port, without credentials, query or fragment.",
    )
  return u
}
async function timed<T>(p: Promise<T>, ms: number) {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      p,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Timeout")), ms)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}
export async function destination(name: string) {
  const entries = await timed(lookup(name, { all: true }), 3000)
  if (!entries.length || !entries.every((x) => publicIP(x.address)))
    throw new Problem("This domain must resolve exclusively to public IP addresses.")
  return entries.find((x) => x.family === 4) || entries[0]
}
// Control is proven by a DNS TXT record or, for shared hosts such as vercel.app
// where the tenant cannot edit DNS, by a file served from the exact hostname.
export async function proof(url: string, challenge: string) {
  const { hostname } = normalize(url)
  const expected = "webops=" + challenge
  const [dns, file] = await Promise.all([
    timed(resolveTxt("_webops." + hostname), 3500)
      .then((records) => records.some((record) => record.join("") === expected))
      .catch(() => false),
    destination(hostname)
      .then((peer) =>
        requestProof(new URL("https://" + hostname + "/.well-known/webops-verification.txt"), peer),
      )
      .then((body) => hasProof(body, expected))
      .catch(() => false),
  ])
  return dns || file
}
// One token per line, so several monitors can share a hostname.
export function hasProof(body: string | null, expected: string) {
  return !!body && body.split(/\r?\n/).some((line) => line.trim() === expected)
}
// Transport takes a pinned address. Only proof() accepts application input.
// Anything except a small, direct 200 response is rejected, including redirects.
export async function requestProof(url: URL, peer: { address: string; family: number }) {
  return await new Promise<string | null>((resolve) => {
    const get = url.protocol === "https:" ? https.get : http.get
    const req = get(
      url,
      {
        agent: false,
        family: peer.family,
        lookup: (_host, _opts, cb) => cb(null, peer.address, peer.family),
        headers: {
          "User-Agent": "WebOpsNexus/1.0 (ownership verification)",
          "Accept-Encoding": "identity",
          Connection: "close",
        },
      },
      (res) => {
        if (res.statusCode !== 200) return finish(null)
        const chunks: Buffer[] = []
        let bytes = 0
        res.on("data", (chunk: Buffer) => {
          bytes += chunk.length
          if (bytes > 8192) return finish(null)
          chunks.push(chunk)
        })
        res.on("end", () => finish(Buffer.concat(chunks).toString("utf8")))
        res.on("error", () => finish(null))
      },
    )
    const timeout = setTimeout(() => finish(null), 5000)
    function finish(body: string | null) {
      clearTimeout(timeout)
      resolve(body)
      req.destroy()
    }
    req.on("error", () => finish(null))
  })
}
export type Reading = {
  code: number | null
  ms: number | null
  loadMs: number | null
  error: string | null
  headers: string[]
  secure: boolean
  sslUntil: Date | null
}
const failure = (error: string): Reading => ({
  code: null,
  ms: null,
  loadMs: null,
  error,
  headers: [],
  secure: false,
  sslUntil: null,
})

// Connect to a vetted address only. Preserve the URL hostname for SNI and Host.
// Never forward cookies, auth or request data. Redirects are observations, not new destinations.
export async function probe(raw: string): Promise<Reading> {
  const start = performance.now()
  try {
    const url = normalize(raw)
    const peer = await destination(url.hostname)
    return await requestDocument(url, peer, start)
  } catch (error) {
    return failure(error instanceof Problem ? error.message : "DNS lookup failed")
  }
}

// Transport takes a pinned address. Only probe() accepts application input.
export async function requestDocument(
  url: URL,
  peer: { address: string; family: number },
  start: number,
): Promise<Reading> {
  const secure = url.protocol === "https:"
  return await new Promise<Reading>((resolve) => {
    const elapsed = () => Math.max(1, Math.round(performance.now() - start))
    const get = secure ? https.get : http.get
    const req = get(
      url,
      {
        agent: false,
        family: peer.family,
        lookup: (_host, _opts, cb) => cb(null, peer.address, peer.family),
        headers: {
          "User-Agent": "WebOpsNexus/1.0 (authorized health check)",
          "Accept-Encoding": "identity",
          Connection: "close",
        },
      },
      (res) => {
        const ms = elapsed()
        const sock = res.socket
        const cert = sock instanceof TLSSocket ? sock.getPeerCertificate() : null
        const sslUntil = cert?.valid_to ? new Date(cert.valid_to) : null
        const headers = securityHeaders.filter((h) => !!res.headers[h])
        const code = res.statusCode || null
        const base = { ms, code, secure, sslUntil, headers, error: null }
        let bytes = 0
        res.on("data", (chunk: Buffer) => {
          bytes += chunk.length
          if (bytes > 2 * 1024 * 1024) {
            finish({ ...base, loadMs: null })
            res.destroy()
          }
        })
        res.on("end", () => finish({ ...base, loadMs: elapsed() }))
        res.on("error", () => finish(failure("Incomplete HTTP response")))
      },
    )
    const timeout = setTimeout(() => {
      finish(failure("Request timed out"))
      req.destroy()
    }, 8000)
    function finish(r: Reading) {
      clearTimeout(timeout)
      resolve(r)
    }
    req.on("error", (err: NodeJS.ErrnoException) => finish(failure(err.code || "Connection failed")))
  })
}

// Optional registry lookups use a fixed provider and supported TLDs only.
export async function registrationExpiry(raw: string) {
  const domain = getDomain(normalize(raw).hostname)
  const tld = domain?.split(".").pop()
  if (!domain || !tld || !["com", "net"].includes(tld)) return null
  const response = await fetch(
    "https://rdap.verisign.com/" + tld + "/v1/domain/" + encodeURIComponent(domain),
    { signal: AbortSignal.timeout(4500), redirect: "error" },
  )
  if (!response.ok) return null
  const data = await response.json()
  const expires = data.events?.find(
    (e: { eventAction: string }) => e.eventAction === "expiration",
  )?.eventDate
  return expires && Number.isFinite(Date.parse(expires)) ? new Date(expires) : null
}
