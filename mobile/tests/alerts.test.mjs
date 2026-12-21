import test from 'node:test'
import assert from 'node:assert/strict'
import { hasDecline, recentReadings } from '../src/screens/farms/alerts.js'

test('an exact 0.15 drop triggers even with floating point rounding', () => {
  assert.equal(hasDecline([{ ndvi: 0.55 }, { ndvi: 0.70 }]), true)
  assert.equal(hasDecline([{ ndvi: 0.551 }, { ndvi: 0.70 }]), false)
  assert.equal(hasDecline([{ ndvi: 0.55 }]), false)
})

test('expired history cannot generate a new warning', () => {
  const rows = [{ date: '2026-03-30', ndvi: 0.5 }, { date: '2026-03-01', ndvi: 0.8 }]
  assert.equal(hasDecline(recentReadings(rows, new Date('2026-03-31T23:59Z'))), true)
  assert.equal(hasDecline(recentReadings(rows, new Date('2026-04-01T00:00Z'))), false)
})
