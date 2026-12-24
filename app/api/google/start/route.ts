import { createHash, randomBytes } from "node:crypto"
import { NextResponse } from "next/server"

export const runtime = "nodejs"
export async function GET() {
  const clientId = process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET
  const redirectUri = process.env.GOOGLE_REDIRECT_URI
  if (!clientId || !clientSecret || !redirectUri)
    return new Response("Google sign-in is not configured.", { status: 503 })
  let callback: URL
  try {
    callback = new URL(redirectUri)
  } catch {
    return new Response("Invalid Google redirect URI.", { status: 503 })
  }
  const local =
    callback.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(callback.hostname)
  if (!local && callback.protocol !== "https:")
    return new Response("Invalid Google redirect URI.", { status: 503 })
  if (
    callback.pathname !== "/api/google/callback" ||
    callback.search ||
    callback.hash ||
    callback.username ||
    callback.password
  )
    return new Response("Invalid Google redirect URI.", { status: 503 })
  const state = randomBytes(32).toString("base64url")
  const verifier = randomBytes(32).toString("base64url")
  const challenge = createHash("sha256").update(verifier).digest("base64url")
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth")
  url.searchParams.set("client_id", clientId)
  url.searchParams.set("redirect_uri", redirectUri)
  url.searchParams.set("response_type", "code")
  url.searchParams.set("scope", "openid email profile")
  url.searchParams.set("state", state)
  url.searchParams.set("code_challenge", challenge)
  url.searchParams.set("code_challenge_method", "S256")
  const response = NextResponse.redirect(url)
  const cookieOptions = {
    httpOnly: true,
    secure: callback.protocol === "https:",
    sameSite: "lax" as const,
    path: "/api/google/callback",
    maxAge: 600,
  }
  response.cookies.set("google_oauth_state", state, cookieOptions)
  response.cookies.set("google_oauth_verifier", verifier, cookieOptions)
  return response
}
