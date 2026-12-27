import test from 'node:test'
import assert from 'node:assert/strict'
import { withNewsText } from '../src/screens/dashboard/news.js'

const stories = [
  { link: 'a', title: 'ऊस', image: 'cane.jpg', language: 'marathi' },
  { link: 'b', title: 'भात', image: 'rice.jpg', language: 'marathi' },
]

test('only text changes even when translations arrive reordered with different photos', () => {
  const translated = withNewsText(stories, [
    { link: 'b', title: 'Rice', language: 'english', image: null },
    { link: 'a', title: 'Sugarcane', language: 'english', image: 'wrong.jpg' },
  ], 'english')
  assert.deepEqual(translated.map(i => [i.title, i.image, i.link]), [
    ['Sugarcane', 'cane.jpg', 'a'], ['Rice', 'rice.jpg', 'b'],
  ])
})

test('loading, missing and stale translations preserve the original article and photo', () => {
  for (const rows of [undefined, [], [{ link: 'b', language: 'english', title: 'Rice' }]]) {
    assert.deepEqual(withNewsText(stories, rows, 'hindi'), stories)
  }
})
