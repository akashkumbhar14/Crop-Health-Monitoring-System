import test from 'node:test'
import assert from 'node:assert/strict'
import { satelliteStatus } from '../src/screens/dashboard/satellite.js'

const now = new Date('2026-03-25T12:00Z')
const farm = { name: 'West', location: { coordinates: [74, 17] } }
test('dashboard directs missing fields and boundaries to setup', () => {
  assert.equal(satelliteStatus(null, now).action, 'My Farms')
  assert.equal(satelliteStatus({ name: 'West' }, now).action, 'Map field')
})
test('stale readings do not appear as a current comparison', () => {
  const old = { date: '2025-12-01', ndvi: 0.96 }
  assert.equal(satelliteStatus({ ...farm, readings: [old] }, now).latest, undefined)
  const latest = { date: '2026-03-24', ndvi: 0.58 }
  assert.equal(satelliteStatus({ ...farm, readings: [latest, old] }, now).change, null)
})
test('a drop is shown with the correct sign and threshold', () => {
  const readings = [{ date: '2026-03-24', ndvi: 0.55 }, { date: '2026-03-20', ndvi: 0.70 }]
  const status = satelliteStatus({ ...farm, readings }, now)
  assert.equal(status.change, -150)
  assert.equal(status.decline, true)
})
