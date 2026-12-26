import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { apiBaseUrl } from '../src/constants/apiBaseUrl.js'

test('local development uses the emulator host on Android and localhost elsewhere', () => {
  assert.equal(apiBaseUrl(undefined, 'android'), 'http://10.0.2.2:8000')
  assert.equal(apiBaseUrl(' ', 'web'), 'http://localhost:8000')
  assert.equal(apiBaseUrl('', 'ios'), 'http://localhost:8000')
})

test('a physical phone or hosted API can override the emulator address', () => {
  assert.equal(apiBaseUrl(' http://127.0.0.1:8000/ ', 'android'), 'http://127.0.0.1:8000')
  assert.equal(apiBaseUrl('https://example.org/api///', 'android'), 'https://example.org/api')
})

test('Android identity and foreground-only permissions survive regeneration', () => {
  const { expo: { android } } = JSON.parse(readFileSync(new URL('../app.json', import.meta.url)))
  assert.equal(android.package, 'com.agroassist.crophealth')
  assert.deepEqual(android.permissions.sort(), ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION'])
  for (const permission of ['CAMERA', 'READ_EXTERNAL_STORAGE', 'WRITE_EXTERNAL_STORAGE']) {
    assert.ok(android.blockedPermissions.includes('android.permission.' + permission))
  }
})
