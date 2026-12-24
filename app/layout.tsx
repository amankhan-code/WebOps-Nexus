import "@fontsource-variable/inter/index.css"
import "./globals.css"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "WebOps Nexus",
  description: "Availability, performance and security for your websites.",
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
