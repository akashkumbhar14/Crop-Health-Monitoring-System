import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { selectedPoint, devicePoint, dailyChecks, forecast } from '../src/screens/dashboard/data.js'
import { cropLabel } from '../src/constants/crops.js'

test('switching fields replaces the point, no selection ignores legacy coordinates', () => {
  assert.equal(selectedPoint(null, 74, 17), null)
  assert.equal(selectedPoint('A', 74, 17).latitude, 17)
  assert.equal(selectedPoint('B', 70, 21).longitude, 70)
  assert.equal(selectedPoint('B', undefined, undefined), null)
})

test('blocked location permission skips prompt and GPS', async () => {
  assert.deepEqual(await devicePoint({
    getForegroundPermissionsAsync: async () => ({ granted: false, canAskAgain: false }),
  }, true), { denied: true, blocked: true })
})

test('first device lookup asks for permission, validates GPS and handles denial', async () => {
  const location = {
    Accuracy: { Balanced: 1 },
    getForegroundPermissionsAsync: async () => ({ status: 'undetermined' }),
    requestForegroundPermissionsAsync: async () => ({ granted: true }),
    getCurrentPositionAsync: async () => ({ coords: { latitude: 18, longitude: 73 } }),
  }
  assert.deepEqual((await devicePoint(location)).point, { latitude: 18, longitude: 73, source: 'Device location' })
  location.getCurrentPositionAsync = async () => ({ coords: { latitude: 180, longitude: 73 } })
  await assert.rejects(devicePoint(location))
  location.requestForegroundPermissionsAsync = async () => ({ granted: false })
  assert.equal((await devicePoint(location)).denied, true)
})

test('reject yesterday as today, including on a successful HTTP response', async t => {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => ({
    current: { time: '2020-01-01T00:00', temperature_2m: 27 }, utc_offset_seconds: 19800,
    daily: { time: ['2020-01-01'] },
  }) }))
  await assert.rejects(forecast(selectedPoint('A', 74, 17)), /Outdated/)
})

test('daily checks restore saved progress only for the same day', () => {
  const raw = JSON.stringify({ date: 'Sunday', items: ['Check soil moisture.'] })
  assert.deepEqual(dailyChecks('a', 'Sunday', raw), ['Check soil moisture.'])
  assert.deepEqual(dailyChecks('a', 'Monday', raw), [])
  assert.deepEqual(dailyChecks(null, 'Sunday', raw), [])
})

test('all labels have five translations and localized crop inputs round trip', () => {
  const labels = JSON.parse(readFileSync(new URL('../src/constants/translations.json', import.meta.url)))
  for (const [key, values] of Object.entries(labels)) {
    for (const lang of ['marathi', 'hindi', 'telugu', 'kannada', 'punjabi']) {
      assert.ok(values[lang]?.trim(), key + ' ' + lang)
    }
    for (const [lang, script] of [['telugu', /[ఀ-౿]/], ['kannada', /[ಀ-೿]/], ['punjabi', /[਀-੿]/]]) {
      assert.match(values[lang], script, key + ' ' + lang)
    }
  }
  for (const name of ['Sugarcane', 'Wheat', 'Rice', 'Tomato', 'Cotton', 'Soybean']) {
    for (const label of Object.values(labels[name])) assert.equal(cropLabel(label), name)
  }
})
