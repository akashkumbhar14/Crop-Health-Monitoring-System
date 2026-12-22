import test from 'node:test'
import assert from 'node:assert/strict'
import { cropLabel } from '../src/constants/crops.js'

test('farm names for the same crop share a translated label', () => {
  for (const name of ['sugar cane', 'SUGARCANE', 'Sugar-cane', 'ऊस', 'गन्ना']) {
    assert.equal(cropLabel(name), 'Sugarcane')
  }
  assert.equal(cropLabel('Millet'), 'Millet')
  assert.equal(cropLabel(null), undefined)
})
