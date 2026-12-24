import { PDFDocument, StandardFonts, rgb } from "pdf-lib"
import type { Workspace } from "./snapshot"
import { millis, pct } from "./analytics"

export async function healthPDF(data: Workspace, websites: string[][], incidents: string[][]) {
  const pdf = await PDFDocument.create()
  pdf.setTitle("WebOps Nexus · Website health")
  const regular = await pdf.embedFont(StandardFonts.Helvetica),
    bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const dark = rgb(0.08, 0.08, 0.15),
    purple = rgb(0.39, 0.25, 0.82),
    gray = rgb(0.36, 0.37, 0.47),
    white = rgb(1, 1, 1)
  const date = (n: string | number) =>
    n ? new Date(n).toISOString().slice(0, 16).replace("T", " ") : "—"
  const create = () => {
    const p = pdf.addPage([842, 595])
    p.drawRectangle({ x: 0, y: 525, width: 842, height: 70, color: dark })
    p.drawRectangle({ x: 0, y: 522, width: 842, height: 3, color: purple })
    p.drawText("WebOps Nexus", { x: 32, y: 551, font: bold, size: 19, color: white })
    p.drawText((data.user.demo ? "DEMO DATA     /     " : "") + "WEBSITE HEALTH", {
      x: 228,
      y: 553,
      font: bold,
      size: 10,
      color: rgb(0.76, 0.67, 1),
    })
    p.drawText(date(data.start) + "   –   " + date(data.end) + "  UTC", {
      x: 556,
      y: 553,
      font: regular,
      size: 11,
      color: white,
    })
    p.drawText(
      "Previous values cover the preceding interval of equal length. Page load measures the initial document.",
      { x: 32, y: 20, font: regular, size: 9, color: gray },
    )
    p.drawText("Page " + pdf.getPageCount(), { x: 765, y: 20, font: regular, size: 9, color: gray })
    return p
  }
  let page = create(),
    y = 490
  const metrics = [
    ["Monitors", data.sites.length],
    ["Checks", data.stats.count],
    ["Uptime", pct(data.stats.uptime)],
    ["Response time", millis(data.stats.ms)],
    ["Incidents", incidents.length - 1],
  ]
  metrics.forEach(([name, value], i) => {
    page.drawText(String(name), { x: 32 + i * 160, y, font: regular, size: 10, color: gray })
    page.drawText(String(value), { x: 32 + i * 160, y: y - 24, font: bold, size: 17, color: dark })
  })
  y -= 63
  async function table(title: string, rows: string[][], widths: number[]) {
    for (let i = 0; i < rows.length; i++) {
      if (y < 66 || (!i && y < 140)) {
        page = create()
        y = 485
      }
      if (i === 0 || y === 485) {
        page.drawText(title, { x: 32, y, font: bold, size: 14, color: purple })
        y -= 28
        page.drawRectangle({ x: 32, y: y - 8, width: 778, height: 26, color: rgb(0.93, 0.92, 0.99) })
        let x = 41
        for (const [j, name] of rows[0].entries()) {
          page.drawText(name, { x, y, font: bold, size: 10, color: purple })
          x += widths[j]
        }
        y -= 27
        if (!i) continue
      }
      let x = 41
      for (const [j, value] of rows[i].entries()) {
        const label = title === "Incident history" && [2, 3].includes(j) ? date(value) : value
        const font = j ? regular : bold
        try {
          let text = label
          while (text.length > 1 && font.widthOfTextAtSize(text, 10) > widths[j] - 24)
            text = text.slice(0, -1)
          page.drawText(text + (text.length < label.length ? "…" : ""), {
            x,
            y,
            size: 10,
            font,
            color: dark,
          })
        } catch {
          // Standard PDF fonts lack non-Latin glyphs. Render only this cell with the system's script fallback.
          const canvas = document.createElement("canvas")
          canvas.width = (widths[j] - 16) * 3
          canvas.height = 48
          const ctx = canvas.getContext("2d")!
          ctx.font = "30px sans-serif"
          ctx.fillText(label, 0, 33, canvas.width)
          page.drawImage(await pdf.embedPng(canvas.toDataURL()), {
            x,
            y: y - 5,
            width: canvas.width / 3,
            height: 16,
          })
        }
        x += widths[j]
      }
      page.drawLine({
        start: { x: 32, y: y - 9 },
        end: { x: 810, y: y - 9 },
        thickness: 0.6,
        color: rgb(0.9, 0.9, 0.94),
      })
      y -= 25
    }
    y -= 14
  }
  await table("Website performance", websites, [224, 80, 92, 92, 98, 98, 94])
  if (incidents.length > 1) await table("Incident history", incidents, [214, 150, 120, 120, 80, 94])
  return pdf.save()
}
