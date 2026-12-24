import { scrypt, randomBytes, timingSafeEqual, createHash } from "node:crypto"
import { cookies } from "next/headers"
import { db } from "./db"

export class Problem extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message)
  }
}
export const localPreview =
  process.env.LOCAL_PREVIEW === "true" &&
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(process.env.APP_ORIGIN || "") &&
  !process.env.VERCEL
const digest = (s: string) => createHash("sha256").update(s).digest("hex")
const cookie = "nexus_session"
const ttl = 7 * 86400
function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, 64, { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 }, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  )
}
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex")
  return salt + "." + (await derive(password, salt)).toString("hex")
}
export async function verifyPassword(password: string, stored: string) {
  const [salt, key] = stored.split(".")
  const hash = await derive(password, salt || "invalid")
  return !!key && timingSafeEqual(hash, Buffer.from(key, "hex"))
}
export async function rateLimit(id: string, limit: number, seconds: number) {
  const key = digest(id)
  const result = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key","reset") VALUES (${key},now()+${seconds}*interval '1 second')
    ON CONFLICT ("key") DO UPDATE SET
    "count" = CASE WHEN "RateLimit"."reset"<now() THEN 1 ELSE "RateLimit"."count"+1 END,
    "reset" = CASE WHEN "RateLimit"."reset"<now() THEN EXCLUDED."reset" ELSE "RateLimit"."reset" END
    RETURNING "count"`
  if (result[0].count > limit) throw new Problem("Too many attempts. Please try again later.", 429)
}
export function audit(userId: string, action: string) {
  return db.audit.create({ data: { userId, action } })
}
export async function logout() {
  const jar = await cookies()
  const token = jar.get(cookie)?.value
  if (token) await db.session.deleteMany({ where: { digest: digest(token) } })
  jar.delete(cookie)
}
export async function signIn(userId: string) {
  await logout()
  const token = randomBytes(32).toString("base64url")
  await db.session.create({
    data: { userId, digest: digest(token), expires: new Date(Date.now() + ttl * 1000) },
  })
  ;(await cookies()).set(cookie, token, {
    httpOnly: true,
    secure: !localPreview && process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: ttl,
    path: "/",
  })
  await audit(userId, "Signed in")
}
export async function currentUser() {
  const token = (await cookies()).get(cookie)?.value
  if (!token) return null
  const session = await db.session.findUnique({
    where: { digest: digest(token) },
    include: { user: true },
  })
  if (!session || session.expires <= new Date() || session.user.disabled) return null
  return session.user
}
export function assertOrigin(req: Request) {
  const origin = req.headers.get("origin")
  const expected = process.env.APP_ORIGIN || new URL(req.url).origin
  if (
    !origin ||
    (origin !== expected && !(localPreview && origin === expected.replace("localhost", "127.0.0.1")))
  )
    throw new Problem("Origin not allowed.", 403)
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
    throw new Problem("Use JSON.", 415)
  if (Number(req.headers.get("content-length")) > 16384) throw new Problem("Request too large.", 413)
}
