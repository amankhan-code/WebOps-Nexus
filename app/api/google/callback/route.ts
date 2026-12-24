import { randomBytes } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { hashPassword, signIn } from "@/lib/auth"

export const runtime = "nodejs"
export async function GET(request: NextRequest) {
  const query = new URL(request.url).searchParams
  const code = query.get("code")
  const state = query.get("state")
  const savedState = request.cookies.get("google_oauth_state")?.value
  const verifier = request.cookies.get("google_oauth_verifier")?.value
  if (!code || !state || !savedState || state !== savedState || !verifier)
    return new Response("Google sign-in could not be verified. Please try again.", { status: 400 })
  const clientId = process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET
  const redirectUri = process.env.GOOGLE_REDIRECT_URI
  if (!clientId || !clientSecret || !redirectUri)
    return new Response("Google sign-in is not configured.", { status: 503 })
  const body = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    code_verifier: verifier,
    grant_type: "authorization_code",
  })
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body,
    cache: "no-store",
  }).catch(() => null)
  if (!tokenResponse?.ok)
    return new Response("Google sign-in failed. Please try again.", { status: 400 })
  const token = (await tokenResponse.json().catch(() => null)) as { access_token?: unknown } | null
  if (typeof token?.access_token !== "string" || !token.access_token)
    return new Response("Google sign-in failed. Please try again.", { status: 400 })
  const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${token.access_token}` },
    cache: "no-store",
  }).catch(() => null)
  if (!profileResponse?.ok)
    return new Response("Google sign-in failed. Please try again.", { status: 400 })
  const profile = (await profileResponse.json().catch(() => null)) as {
    sub?: unknown
    email?: unknown
    email_verified?: unknown
    name?: unknown
  } | null
  if (
    !profile ||
    typeof profile.sub !== "string" ||
    !profile.sub ||
    typeof profile.email !== "string" ||
    profile.email_verified !== true
  )
    return new Response("A verified Google email is required.", { status: 400 })
  const email = profile.email.trim().toLowerCase()
  if (!email || email.length > 254) return new Response("Invalid Google email.", { status: 400 })
  const existing = await db.user.findUnique({ where: { googleSub: profile.sub } })
  if (!existing && (await db.user.findUnique({ where: { email } })))
    return new Response("This email is already registered. Sign in with your existing method.", {
      status: 409,
    })
  const name =
    typeof profile.name === "string" && profile.name.trim() ? profile.name.trim().slice(0, 100) : email
  const user =
    existing ??
    (await db.user.create({
      data: {
        email,
        googleSub: profile.sub,
        name,
        password: await hashPassword(randomBytes(32).toString("base64url")),
        emailVerified: true,
      },
    }))
  if (user.disabled) return new Response("This account is disabled.", { status: 403 })
  await signIn(user.id)
  const response = NextResponse.redirect(new URL("/overview", redirectUri))
  response.cookies.set("google_oauth_state", "", { path: "/api/google/callback", maxAge: 0 })
  response.cookies.set("google_oauth_verifier", "", { path: "/api/google/callback", maxAge: 0 })
  return response
}
