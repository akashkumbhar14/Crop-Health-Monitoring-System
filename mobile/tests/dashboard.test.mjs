import test from 'node:test'
import assert from 'node:assert/strict'
import { advisories, defaultPoint, farmPoint, observations, weatherCondition } from '../src/screens/dashboard/data.js'

const forecast = {
  current: { temperature_2m: 28, relative_humidity_2m: 84, weather_code: 2 },
  daily: { time: ['2026-12-21', '2026-12-22'], precipitation_probability_max: [78, 0],
    temperature_2m_max: [30, 31], temperature_2m_min: [18, 19], weather_code: [61, 0] },
}

test('accepts valid GeoJSON coordinates and rejects unusable values', () => {
  assert.deepEqual(farmPoint([74, 16]), { longitude: 74, latitude: 16, source: 'My Farm' })
  assert.ok(farmPoint([0, 0]))
  for (const input of [null, [], [1, 91], [-181, 0], ['74', 16], [0, NaN]]) {
    assert.equal(farmPoint(input), null)
  }
})

test('current conditions and future daily highs remain independent', () => {
  const result = observations(forecast, 'My Farm')
  assert.equal(result.temperature, 28)
  assert.equal(weatherCondition(result.code)[1], 'Partly Cloudy')
  assert.equal(weatherCondition(result.days[0].code)[1], 'Raining')
  assert.equal(result.days[1].high, 31)
  assert.equal(result.days[1].rain, 0)
})

test('missing observations are never replaced by sample temperatures', () => {
  assert.throws(() => observations({}, 'My Farm'))
  assert.throws(() => observations({ ...forecast, daily: {} }, 'My Farm'))
})

test('fallback forecast never triggers farm alerts', () => {
  assert.deepEqual(advisories(observations(forecast, defaultPoint.source)), [])
  assert.deepEqual(advisories(undefined), [])
})

test('local rain, heat and humidity trigger relevant field checks', () => {
  const local = observations(forecast, 'My Farm')
  assert.deepEqual(advisories(local).map(a => a.id), ['rain', 'humidity'])
  assert.deepEqual(advisories({ ...local, temperature: 35, days: [{ rain: 0 }] }).map(a => a.id), ['heat'])
  assert.deepEqual(advisories({ ...local, humidity: 55, days: [{ rain: 0 }] }), [])
})
