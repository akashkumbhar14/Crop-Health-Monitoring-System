import { hasDecline, recentReadings } from '../farms/alerts.js'

export function satelliteStatus(farm, now) {
  if (!farm?.name) return { message: 'Choose a field to track vegetation.', action: 'My Farms' }
  if (!farm.location) return { message: 'Draw the field boundary to enable satellite checks.', action: 'Map field' }
  const [latest, previous] = recentReadings(farm.readings || [], now)
  if (!latest) return { message: 'No usable reading in the last 30 days.', action: 'Open field checks' }
  const change = previous ? Math.round(latest.ndvi * 1000) - Math.round(previous.ndvi * 1000) : null
  const decline = hasDecline([latest, previous].filter(Boolean))
  const message = decline ? 'Vegetation declined. Inspect the field.' :
    previous ? 'Change since the previous reading' : 'Waiting for a second reading.'
  return { latest, previous, change, decline, message, action: 'Open field checks' }
}
