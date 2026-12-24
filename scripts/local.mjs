import EmbeddedPostgres from "embedded-postgres"
import { randomBytes } from "node:crypto"
import { existsSync, writeFileSync, mkdirSync } from "node:fs"
import { resolve } from "node:path"
import { spawn } from "node:child_process"
import { once } from "node:events"
import "dotenv/config"

const port = 55438,
  databaseDir = resolve(".local", "postgres")
mkdirSync(".local", { recursive: true })
if (!existsSync(".env")) {
  const key = randomBytes(24).toString("hex")
  writeFileSync(
    ".env",
    `DATABASE_URL="postgresql://postgres:${key}@127.0.0.1:${port}/postgres"
APP_ORIGIN="http://localhost:3000"
LOCAL_PREVIEW=true
`,
    { flag: "wx", mode: 0o600 },
  )
  process.loadEnvFile(".env")
}
const url = new URL(process.env.DATABASE_URL)
if (
  url.hostname !== "127.0.0.1" ||
  url.port !== String(port) ||
  url.pathname !== "/postgres" ||
  url.username !== "postgres"
) {
  throw Error(
    "npm run local is reserved for the embedded database. Use db:deploy, dev and worker for external databases.",
  )
}
const cluster = new EmbeddedPostgres({
  databaseDir,
  user: "postgres",
  password: url.password,
  port,
  persistent: true,
  authMethod: "scram-sha-256",
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
  postgresFlags: ["-h", "127.0.0.1"],
  autoRehydrateSymlinks: true,
})
if (!existsSync(resolve(databaseDir, "PG_VERSION"))) await cluster.initialise()
await cluster.start()
const run = (file, ...args) =>
  spawn(process.execPath, ["node_modules/" + file, ...args], { stdio: "inherit", windowsHide: true })
for (const args of [["generate"], ["migrate", "deploy"]]) {
  const [code] = await once(run("prisma/build/index.js", ...args), "exit")
  if (code) process.exit(code)
}
console.log("Nexus database ready.")
if (!process.argv.includes("--db-only")) {
  const worker = run("tsx/dist/cli.mjs", "worker.ts")
  const next = run(
    "next/dist/bin/next",
    ...(process.argv.includes("--built") ? ["start"] : ["dev", "--webpack"]),
    "-H",
    "127.0.0.1",
    "-p",
    "3000",
  )
  await Promise.race([once(next, "exit"), once(worker, "exit")])
  next.kill()
  worker.kill()
  await cluster.stop()
  process.exit(0)
}
