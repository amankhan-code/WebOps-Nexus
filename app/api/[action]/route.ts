import { z } from "zod"
import { Prisma } from "@prisma/client"
import { db } from "@/lib/db"
import {
  currentUser,
  assertOrigin,
  Problem,
  hashPassword,
  verifyPassword,
  signIn,
  logout,
  rateLimit,
  localPreview,
  audit,
} from "@/lib/auth"
import { makeDemo } from "@/lib/demo"
import { snapshot } from "@/lib/snapshot"
import { action, credentials } from "@/lib/actions"

export const runtime = "nodejs"
export const maxDuration = 30
type Context = { params: Promise<{ action: string }> }
const send = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } })
function fail(err: unknown) {
  if (err instanceof Problem) return send({ error: err.message }, err.status)
  if (err instanceof z.ZodError) return send({ error: err.issues[0].message }, 400)
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002")
      return send({ error: "That email, URL or public slug is already in use." }, 409)
    if (err.code === "P2025") return send({ error: "Item not found." }, 404)
  }
  console.error(
    "API operation failed",
    err instanceof Error ? err.name : "Unknown",
    err instanceof Prisma.PrismaClientKnownRequestError ? err.code : "",
  )
  return send({ error: "Unable to complete this request. Check the database and server logs." }, 500)
}
export async function GET(req: Request, ctx: Context) {
  try {
    if ((await ctx.params).action !== "workspace") throw new Problem("Unknown route.", 404)
    const user = await currentUser()
    if (!user) return send({ anonymous: true, preview: localPreview }, localPreview ? 200 : 401)
    return send(await snapshot(user, new URL(req.url).searchParams))
  } catch (e) {
    return fail(e)
  }
}
export async function POST(req: Request, ctx: Context) {
  try {
    assertOrigin(req)
    const kind = (await ctx.params).action
    const body = await req.text()
    if (body.length > 16384) throw new Problem("Request too large.", 413)
    let raw
    try {
      raw = JSON.parse(body)
    } catch {
      throw new Problem("Invalid JSON.")
    }
    const client =
      process.env.TRUST_PROXY === "true"
        ? req.headers.get("x-forwarded-for")?.split(",")[0] || "shared"
        : "shared"
    if (kind === "demo" && localPreview) {
      if (!(await currentUser())?.demo) {
        await rateLimit("demo:" + client, 40, 600)
        await signIn(await makeDemo())
      }
      return send({})
    }
    if (kind === "register" || kind === "login") {
      await rateLimit("auth:" + client, 50, 600)
      const { email, password } = credentials.parse(raw)
      await rateLimit("auth-mail:" + email, 10, 600)
      if (kind === "login") {
        const account = await db.user.findUnique({ where: { email } })
        if (
          !(await verifyPassword(password, account?.password || "")) ||
          !account ||
          account.disabled ||
          account.demo
        )
          throw new Problem("Email or password is incorrect.", 401)
        await signIn(account.id)
      } else {
        const name = z.string().trim().min(1).max(60).parse(raw.name)
        const account = await db.user.create({
          data: { email, name, password: await hashPassword(password) },
        })
        await signIn(account.id)
      }
      return send({})
    }
    const user = await currentUser()
    if (!user) throw new Problem("Sign in to continue.", 401)
    if (kind === "logout") {
      await audit(user.id, "Signed out")
      await logout()
      return send({})
    }
    return send(await action(user, kind, raw))
  } catch (e) {
    return fail(e)
  }
}
