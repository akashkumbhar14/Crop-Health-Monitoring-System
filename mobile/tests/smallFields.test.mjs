import test from 'node:test'
import assert from 'node:assert/strict'
import { parseCorners, parsePoint } from '../src/screens/farms/corners.js'
import { tileGrid, project, overlayFrame, distanceScale } from '../src/screens/farms/mapTiles.js'

test('accepts DMS and decimal pins without swapping longitude and latitude', () => {
  const result = parseCorners('17°00′00″N 74°00′00″E,\n17,74.001\n17.001,74.001')
  assert.deepEqual(result[0], [74, 17])
  assert.deepEqual(parsePoint('17°30′00″S 74°15′00″W'), [-74.25, -17.5])
  assert.throws(() => parsePoint('17°61′00″N 74°00′00″E'))
})

test('local image edges line up with their map pins at maximum zoom', () => {
  const size = 256 * 2 ** 21
  const bounds = [[74,17.001], [74.001,17]]
  const frame = overlayFrame({bounds}, size)
  assert.deepEqual([frame.left,frame.top],project(bounds[0],size))
  assert.deepEqual([frame.left+frame.width,frame.top+frame.height],project(bounds[1],size))
  assert.deepEqual(tileGrid(21), { level:19, edge:1024 })
  assert.ok(distanceScale(17,21).width <= 88)
})

test('satellite zoom preserves the target position', () => {
  const size = 256 * 2 ** 19
  const center = [74,17]
  const frame = overlayFrame({center,span:512},size)
  assert.deepEqual([frame.left+frame.width/2,frame.top+frame.height/2],project(center,size))
})
