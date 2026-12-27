import { acres } from './corners.js'

const configured = Number(process.env.EXPO_PUBLIC_FARM_AREA_WARNING_PERCENT)
export const warningPercent = Number.isFinite(configured) && configured > 0 ? configured : 15

export function enteredAcres(text) {
  const value = text.trim().replace(/[०-९]/g, c => String(c.charCodeAt(0) - 0x966)).replace(',', '.')
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(value)) return null
  const number = Number(value)
  return number > 0 && Number.isFinite(number) ? number : null
}

export function difference(entered, mapped, threshold = warningPercent) {
  if (!(entered > 0 && mapped > 0)) return null
  const percent = Math.abs(entered - mapped) * 100 / mapped
  return { percent, significant: percent + 1e-9 >= threshold }
}

function intersects(a, b, c, d) {
  const cross = ([x, y], [i, j], [u, v]) => (i - x) * (v - y) - (j - y) * (u - x)
  const overlap = (x, y, u, v) => Math.max(Math.min(x, y), Math.min(u, v)) <= Math.min(Math.max(x, y), Math.max(u, v))
  return [0, 1].every(i => overlap(a[i], b[i], c[i], d[i])) &&
    cross(a, b, c) * cross(a, b, d) <= 0 && cross(c, d, a) * cross(c, d, b) <= 0
}

// Match the API's local projection and size limits. At most 64 edges.
export function measuredAcres(points) {
  const n = points.length
  if (n < 3 || n > 64 || new Set(points.map(p => p.join(','))).size !== n) return null
  const [lon, lat] = points[0]
  const scale = 111320 * Math.cos(lat * Math.PI / 180)
  for (let i = 0; i < n; ++i) {
    const [x, y] = points[i]
    if (Math.abs(x) > 180 || Math.abs(y) > 80 || Math.abs(x - lon) * scale > 3000 ||
        Math.abs(y - lat) * 111320 > 3000) return null
    for (let j = i + 2; j < n; ++j) {
      if (i === 0 && j === n - 1) continue
      if (intersects(points[i], points[i + 1], points[j], points[(j + 1) % n])) return null
    }
  }
  const area = acres(points)
  const meters = area * 4046.8564224
  return meters >= 100 && meters <= 4000000 ? Number(area.toFixed(3)) : null
}
