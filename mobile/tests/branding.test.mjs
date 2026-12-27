import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

const root = new URL('../', import.meta.url)

test('launcher, splash and web icons are square PNG assets', () => {
  const { expo } = JSON.parse(readFileSync(new URL('app.json', root), 'utf8'))
  for (const file of [expo.icon, expo.android.adaptiveIcon.foregroundImage, expo.splash.image, expo.web.favicon]) {
    const png = readFileSync(new URL(file, root))
    assert.equal(png.toString('ascii', 1, 4), 'PNG', file)
    assert.equal(png.readUInt32BE(16), png.readUInt32BE(20), file)
  }
})

test('UI and translations use icons instead of emoji', () => {
  const src = new URL('src/', root)
  for (const file of readdirSync(src, { recursive: true })) {
    if (!/\.(jsx?|tsx?|json)$/.test(file)) continue
    const text = readFileSync(new URL(file.replaceAll('\\', '/'), src), 'utf8')
    // Preserve plain copyright signs in map attribution.
    assert.doesNotMatch(text, /(?:\p{Regional_Indicator}|(?![\u00a9\u00ae])\p{Extended_Pictographic}|\uFE0F)/u, file)
  }
})
