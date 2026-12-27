import assert from 'node:assert/strict'
import test from 'node:test'
import { enteredAcres, difference, measuredAcres } from '../src/screens/farms/area.js'

test('warn only for substantial differences relative to the mapped acreage', () => {
  assert.equal(difference(1.5, 1, 15).significant, true)
  assert.equal(difference(20, 19, 15).significant, false)
  assert.equal(difference(1.15, 1, 15).significant, true)
  assert.equal(difference(1.15, 1, 20).significant, false)
  assert.equal(difference(0.8, 1, 15).significant, true)
  assert.equal(difference(1, null), null)
})

test('manual acres accept local numerals and reject malformed values', () => {
  assert.equal(enteredAcres(' १,५ '), 1.5)
  for (const value of ['0', '-1', '1e2', '', '1.2.3']) assert.equal(enteredAcres(value), null)
})

test('map rejects crossed, tiny, repeated and oversized corners', () => {
  const [a,b,c,d] = [[74,17],[74.001,17],[74.001,17.001],[74,17.001]]
  assert.equal(measuredAcres([a,b,c,d]), 2.928)
  for (const points of [[a,b], [a,b,d,c], [a,b,c,a], [a,b,[74.0001,17.000001]], [a,b,[74,18]]]) {
    assert.equal(measuredAcres(points), null)
  }
})
