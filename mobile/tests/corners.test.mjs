import test from 'node:test'
import assert from 'node:assert/strict'
import { appendCorner, mapCorner, moveCenter, fieldZoom } from '../src/screens/farms/corners.js'

test('map taps preserve the order of distinct corners and close without duplicating the first', () => {
  const taps = [[90, 90], [90, 210], [210, 210], [210, 90], [90, 90]]
  const points = taps.reduce((list, [x, y]) =>
    appendCorner(list, mapCorner([74, 17], 17, 300, 300, x, y)), [])
  assert.equal(points.length, 4)
  assert.ok(points[0][0] < 74 && points[0][1] > 17)
  assert.ok(points[2][0] > 74 && points[2][1] < 17)
  assert.equal(appendCorner(points, [NaN, NaN]), points)
})

test('limit matches the field API', () => {
  let points = []
  for (let i = 0; i < 70; i++) points = appendCorner(points, [74 + i / 100000, 17])
  assert.equal(points.length, 64)
})

test('a long pan moves the map over 200 km without changing saved corners', () => {
  const origin = [74, 17]
  const shifted = moveCenter(origin, 6, -160, 0)
  assert.ok(shifted[0] - origin[0] > 3)
  assert.deepEqual(origin, [74, 17])
  const back = moveCenter(shifted, 6, 160, 0)
  assert.ok(Math.abs(back[1] - 17) < 1e-8)
  assert.equal(back[0], 74)
})

test('fit zoom adapts to the plot size and supports a single pin', () => {
  assert.equal(fieldZoom([[74, 17]]), 19)
  assert.ok(fieldZoom([[74, 17], [74.02, 17.02]]) < fieldZoom([[74, 17], [74.001, 17.001]]))
})

import { acres, closestPin } from '../src/screens/farms/corners.js'

test('live area matches backend approximation, independent of winding', () => {
  const ring = [[74, 17], [74.001, 17], [74.001, 17.001], [74, 17.001]]
  assert.equal(acres(ring).toFixed(3), '2.928')
  assert.equal(acres([ring[0], ...ring.slice(1).reverse()]).toFixed(3), '2.928')
  assert.equal(acres(ring.slice(0, 2)), 0)
})

test('dragging grabs only the nearest pin within reach', () => {
  const pins = [[10, 10], [22, 10]]
  assert.equal(closestPin(pins, 20, 11), 1)
  assert.equal(closestPin(pins, 100, 100), -1)
})
