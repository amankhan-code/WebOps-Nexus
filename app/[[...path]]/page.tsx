import { Nexus } from "@/components/nexus"
import { localPreview } from "@/lib/auth"
export const dynamic = "force-dynamic"
export default async function Page({ params }: { params: Promise<{ path?: string[] }> }) {
  const { path } = await params
  return (
    <Nexus initial={path?.join("/") || (localPreview ? "overview" : "home")} preview={localPreview} />
  )
}
