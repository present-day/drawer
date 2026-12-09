import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PNG } from 'pngjs'

/**
 * Checks frames of the "Footer + long list (loop)" story, scaled to 402px
 * wide, for a sheet whose list (or row photos) or footer isn't painted.
 *
 * The sheet is found by the story's magenta rail on its left edge. Below the
 * sheet's top, the list band must hold saturated pixels (row colors or
 * photos), and wherever the footer should be on screen its dark button must
 * be. The footer's offset from the sheet top is learned from the frames
 * themselves (the most common one), since content is laid out for the stop.
 */
export type Frame = {
  file: string
  top: number | null
  issues: string[]
}

const isRail = (r: number, g: number, b: number) => r > 200 && b > 200 && g < 80

export function analyzeFrames(dir: string): Frame[] {
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.png'))
    .sort()
  const rows = files.map((file) => {
    const png = PNG.sync.read(readFileSync(join(dir, file)))
    const { width, height, data } = png
    // Clear of the status bar above and Safari's toolbar below.
    const minY = Math.round(height * 0.08)
    const maxY = Math.round(height * 0.88)
    const px = (x: number, y: number) => {
      const o = (y * width + x) * 4
      return [data[o], data[o + 1], data[o + 2]] as const
    }
    let top: number | null = null
    for (let y = minY; y < maxY - 3; y++) {
      if ([0, 1, 2].every((d) => isRail(...px(2, y + d)))) {
        top = y
        break
      }
    }
    const saturated = (y0: number, y1: number) => {
      let n = 0
      let hits = 0
      for (let y = y0; y < y1; y += 2) {
        for (let x = 20; x < width - 20; x += 4) {
          const [r, g, b] = px(x, y)
          n++
          if (Math.max(r, g, b) - Math.min(r, g, b) > 60) hits++
        }
      }
      return n ? hits / n : null
    }
    let dark: number | null = null
    if (top !== null) {
      for (let y = top + 40; y < maxY; y++) {
        const [r, g, b] = px(Math.round(width * 0.75), y)
        if (r < 60 && g < 60 && b < 60) {
          dark = y
          break
        }
      }
    }
    const listTop = top === null ? 0 : top + 70
    const listEnd = Math.min(maxY, dark ?? maxY, top === null ? 0 : top + 300)
    const list =
      top !== null && listEnd - listTop > 40
        ? saturated(listTop, listEnd)
        : null
    return { file, top, dark, list, maxY }
  })

  const offsets = rows
    .filter((r) => r.top !== null && r.dark !== null)
    .map((r) => (r.dark as number) - (r.top as number))
  const counts = new Map<number, number>()
  for (const o of offsets) counts.set(o, (counts.get(o) ?? 0) + 1)
  const footerOffset = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0]

  return rows.map(({ file, top, dark, list, maxY }) => {
    const issues: string[] = []
    if (list !== null && list < 0.2)
      issues.push(`list unpainted (${list.toFixed(2)})`)
    if (
      top !== null &&
      footerOffset !== undefined &&
      top + footerOffset < maxY - 30
    ) {
      if (dark === null || Math.abs(dark - top - footerOffset) > 6) {
        issues.push(`footer missing at y=${top + footerOffset}`)
      }
    }
    return { file, top, issues }
  })
}
