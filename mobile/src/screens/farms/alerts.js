// Sentinel observations cover the last 30 complete UTC days.
export function recentReadings(readings, now = new Date()) {
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  return readings.filter(({ date }) => {
    const time = Date.parse(date)
    return time >= end - 30 * 86400000 && time < end
  })
}

export function hasDecline(readings) {
  if (readings.length < 2) return false
  // Values are stored to three decimals. Compare integer thousandths at the threshold.
  return Math.round(readings[1].ndvi * 1000) - Math.round(readings[0].ndvi * 1000) >= 150
}
