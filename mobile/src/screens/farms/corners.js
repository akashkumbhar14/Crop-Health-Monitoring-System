export function moveCenter(origin, zoom, dx, dy) {
  const [lon, lat] = mapCorner(origin, zoom, 0, 0, -dx, -dy)
  return [Math.max(-180, Math.min(180, lon)), Math.max(-80, Math.min(80, lat))]
}

export function fieldZoom(points) {
  if (!points.length) return 5
  const [lon, lat] = midpoint(points)
  const radius = Math.max(...points.map(([x, y]) =>
    Math.max(Math.abs(x - lon), Math.abs(y - lat) / Math.cos(lat * Math.PI / 180))))
  return Math.max(2, Math.min(19, Math.floor(Math.log2(105 * 360 / (256 * radius)))))
}

export function mapCorner(center, zoom, width, height, x, y) {
  const size = 256 * 2 ** zoom
  const rad = Math.PI / 180
  const lon = center[0] + (x - width / 2) * 360 / size
  const mercator = Math.asinh(Math.tan(center[1] * rad)) - (y - height / 2) * 2 * Math.PI / size
  return [lon, Math.atan(Math.sinh(mercator)) / rad]
}

export function appendCorner(points, point) {
  const [lon, lat] = point
  if (points.length >= 64 || !(Math.abs(lon) <= 180 && Math.abs(lat) <= 80) ||
      points.some(([x, y]) => Math.abs(x - lon) < 1e-7 && Math.abs(y - lat) < 1e-7)) return points
  return [...points, point]
}

function angle(value, axis) {
  if (/^[+-]?\d+(?:\.\d+)?$/.test(value)) return Number(value)
  const dms = value.match(/^(\d{1,3})\s*°\s*(\d{1,2})\s*['′’]\s*(\d+(?:\.\d+)?)\s*["″”]?\s*([NSEW])$/i)
  if (!dms || +dms[2] >= 60 || +dms[3] >= 60 ||
      !axis.includes(dms[4].toUpperCase())) throw Error('Invalid angle')
  return (+dms[1] + dms[2] / 60 + dms[3] / 3600) * (/[SW]/i.test(dms[4]) ? -1 : 1)
}

export function parsePoint(line) {
  const dms = line.trim().match(/^(.+[NS])[\s,]+(.+[EW])$/i)
  const pair = dms ? dms.slice(1) : line.split(',')
  if (pair.length !== 2) throw Error('Invalid coordinates')
  const lat = angle(pair[0].trim(), 'NS')
  const lon = angle(pair[1].trim(), 'EW')
  if (Math.abs(lat) > 80 || Math.abs(lon) > 179.9) throw Error('Invalid coordinates')
  return [lon, lat]
}

export function parseCorners(text) {
  const points = text.trim().split(/\r?\n/).filter(line => line.trim()).map(line =>
    parsePoint(line.trim().replace(/,$/, '')))
  if (points.length < 3 || points.length > 64 ||
      new Set(points.map(point => point.join(','))).size !== points.length) {
    throw new Error('Invalid corners')
  }
  return points
}

export function midpoint(points) {
  if (!points?.length) return undefined
  return [0, 1].map(axis => {
    const values = points.map(point => point[axis])
    return (Math.min(...values) + Math.max(...values)) / 2
  })
}

export function acres(points) {
  if (points.length < 3) return 0
  const [lon, lat] = points[0]
  let twiceArea = 0
  points.forEach(([x, y], i) => {
    const [a, b] = points[(i + 1) % points.length]
    twiceArea += (x - lon) * (b - lat) - (a - lon) * (y - lat)
  })
  return Math.abs(twiceArea) * 111320 ** 2 * Math.cos(lat * Math.PI / 180) / (2 * 4046.8564224)
}

export function closestPin(pixels, x, y) {
  let distance = 19
  let index = -1
  pixels.forEach(([a, b], i) => {
    const d = Math.hypot(a - x, b - y)
    if (d < distance) { index = i; distance = d }
  })
  return index
}
