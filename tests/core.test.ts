import test from "node:test"
import assert from "node:assert/strict"
import { createServer } from "node:http"
import { once } from "node:events"
import { hashPassword, verifyPassword } from "../lib/auth"
import {
  normalize,
  publicIP,
  requestDocument,
  requestProof,
  hasProof,
  probe,
  securityHeaders,
  type Reading,
} from "../lib/network"
import { classify, findings, nextDelay } from "../lib/monitor"
import { health, summarize, series, risk } from "../lib/analytics"
import { range } from "../lib/snapshot"

const healthy: Reading = {
  code: 200,
  ms: 250,
  loadMs: 400,
  headers: securityHeaders,
  secure: true,
  error: null,
  sslUntil: null,
}
const cfg = { threshold: 500, sslUntil: null, domainUntil: null }
test("password hashing creates unique salts, accepts only the correct password", async () => {
  const a = await hashPassword("test password")
  assert.notEqual(a, await hashPassword("test password"))
  assert.ok(await verifyPassword("test password", a))
  assert.ok(!(await verifyPassword("test Password", a)))
})
test("normalizes case and removes default web port", () =>
  assert.equal(normalize("https://WWW.Example.COM:443/health").href, "https://www.example.com/health"))
for (const url of [
  "ftp://bad.com",
  "https://user:secret@bad.com",
  "https://localhost",
  "http://[::1]",
  "http://2130706433",
  "https://bad.com:9000",
  "https://bad.com?token=secret",
  "https://metadata.google.internal",
  "https://site.test",
]) {
  test("rejects " + url, () => assert.throws(() => normalize(url)))
}
test("non-public address ranges are excluded", () => {
  for (const address of [
    "127.0.0.1",
    "10.5.6.7",
    "169.254.169.254",
    "100.64.0.2",
    "198.18.0.2",
    "192.168.5.2",
    "224.1.2.3",
    "168.63.129.16",
    "::",
    "::1",
    "fc00::123",
    "fe80::1",
    "::ffff:10.0.0.1",
    "2001:db8::1",
    "64:ff9b::1",
    "2002::1",
    "3fff::1",
  ])
    assert.equal(publicIP(address), false, address)
  assert.ok(publicIP("1.1.1.1") && publicIP("2606:4700:4700::1111"))
})
test("probe rejects loopback before making a request", async () =>
  assert.equal((await probe("http://localhost")).code, null))
test("real HTTP transport measures a local fixture, pins Host, caps reads and refuses to follow redirects", async () => {
  const hosts: string[] = []
  const server = createServer((req, res) => {
    hosts.push(req.headers.host || "")
    if (req.url === "/redirect") res.writeHead(302, { Location: "/never" })
    else if (req.url === "/large") res.write("a".repeat(2 * 1024 * 1024 + 1))
    else res.writeHead(200, { "Content-Security-Policy": "default-src 'self'" })
    res.end("ok")
  })
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  try {
    const addr = server.address()
    assert.ok(addr && typeof addr === "object")
    const run = (path: string) =>
      requestDocument(
        new URL("http://fixture.invalid:" + addr.port + path),
        { address: "127.0.0.1", family: 4 },
        performance.now(),
      )
    const success = await run("/")
    assert.equal(success.code, 200)
    assert.ok(success.ms && success.loadMs && success.loadMs >= success.ms)
    assert.deepEqual(success.headers, ["content-security-policy"])
    assert.equal((await run("/redirect")).code, 302)
    assert.equal((await run("/large")).loadMs, null)
    assert.deepEqual(hosts, Array(3).fill("fixture.invalid:" + addr.port))
  } finally {
    server.close()
  }
})
test("verification file needs an exact token line", () => {
  assert.ok(hasProof("webops=other\r\nwebops=abc\r\n", "webops=abc"))
  assert.ok(!hasProof("webops=abcd", "webops=abc"))
  assert.ok(!hasProof("<p>webops=abc</p>", "webops=abc"))
  assert.ok(!hasProof(null, "webops=abc"))
})
test("verification transport rejects redirects, errors and large files", async () => {
  const paths: string[] = []
  const server = createServer((req, res) => {
    paths.push(req.url || "")
    if (req.url === "/redirect") res.writeHead(302, { Location: "/ok" })
    if (req.url === "/missing") res.writeHead(404)
    res.end(req.url === "/large" ? "webops=abc\n" + "a".repeat(9000) : "webops=abc\n")
  })
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  try {
    const addr = server.address()
    assert.ok(addr && typeof addr === "object")
    const run = (path: string) =>
      requestProof(new URL("http://fixture.invalid:" + addr.port + path), {
        address: "127.0.0.1",
        family: 4,
      })
    assert.equal(await run("/ok"), "webops=abc\n")
    for (const path of ["/redirect", "/missing", "/large"]) assert.equal(await run(path), null, path)
    assert.deepEqual(paths, ["/ok", "/redirect", "/missing", "/large"])
  } finally {
    server.close()
  }
})
test("unverified sites are never scheduled faster than five minutes", () => {
  assert.equal(nextDelay({ interval: 60, verified: false }), 300)
  assert.equal(nextDelay({ interval: 900, verified: false }), 900)
  assert.equal(nextDelay({ interval: 60, verified: true }), 60)
})
test("200 at the threshold is online", () => assert.equal(classify(healthy, 250), "online"))
test("a slow successful check is degraded", () => assert.equal(classify(healthy, 249), "degraded"))
test("HTTP 503 and socket errors are offline", () => {
  assert.equal(classify({ ...healthy, code: 503 }, 500), "offline")
  assert.equal(classify({ ...healthy, code: null }, 500), "offline")
})
test("TLS and registration warnings honor lead days", () => {
  const date = new Date(Date.now() + 12 * 86400000)
  assert.deepEqual(
    [...findings(healthy, { ...cfg, sslUntil: date, domainUntil: date }, 30).keys()],
    ["ssl", "domain"],
  )
  assert.equal(findings(healthy, { ...cfg, sslUntil: date }, 5).size, 0)
})
test("no security score without a response", () =>
  assert.equal(risk({ hasResponse: false, secure: false, headers: [], sslUntil: null }, 0), null))
test("no checks do not imply success", () => assert.equal(summarize([]).uptime, null))
test("aggregate uptime weights counts and ignores missing timings", () => {
  const b = {
    siteId: "x",
    slot: 0,
    count: 3,
    down: 1,
    slow: 0,
    total: 500,
    timed: 2,
    load: 360,
    loaded: 1,
  }
  const summary = summarize([b, { ...b, down: 0, count: 1 }])
  assert.equal(summary.uptime, 75)
  assert.equal(summary.ms, 250)
  assert.equal(summary.load, 360)
  assert.equal(series([b], 0, 96000)[1].ms, null)
})
test("health excludes paused and pending sites", () => {
  assert.equal(
    health([
      { state: "online", enabled: true },
      { state: "degraded", enabled: true },
      { state: "offline", enabled: false },
      { state: "pending", enabled: true },
    ]).score,
    75,
  )
})
test("custom date bounds are ordered and limited", () => {
  assert.throws(() => range(new URLSearchParams("start=3&end=1"), Date.now()))
  assert.throws(() => range(new URLSearchParams("days=5000"), Date.now()))
})
