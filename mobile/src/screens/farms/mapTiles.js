export const maxZoom = 21

// At close zoom enlarge the existing tiles and the vector overlay together.
// Never ask the street tile server for unavailable zoom levels.
export function tileGrid(zoom) {
  const level = Math.min(zoom, 19)
  return { level, edge: 256 * 2 ** (zoom - level) }
}

export function tileUrl(level, x, y) {
  return 'https://tile.openstreetmap.org/' + [level, x, y].join('/') + '.png'
}

export function project([lon, lat], size) {
  const rad = Math.PI / 180
  return [(lon + 180) / 360 * size, (1 - Math.asinh(Math.tan(lat * rad)) / Math.PI) * size / 2]
}

export function overlayFrame(overlay, size) {
  if (overlay.bounds) {
    const [west, north] = project(overlay.bounds[0], size)
    const [east, south] = project(overlay.bounds[1], size)
    return { left: west, top: north, width: east - west, height: south - north }
  }
  const [x, y] = project(overlay.center, size)
  const side = overlay.span * size / 40075016.686
  return { left: x - side / 2, top: y - side / 2, width: side, height: side }
}

export function distanceScale(latitude, zoom) {
  const resolution = 40075016.686 * Math.cos(latitude * Math.PI / 180) / (256 * 2 ** zoom)
  const unit = 10 ** Math.floor(Math.log10(88 * resolution))
  const meters = [5, 2, 1].find(n => n * unit <= resolution * 88) * unit
  return { width: meters / resolution, label: meters >= 1000 ? meters / 1000 + ' km' : meters + ' m' }
}
