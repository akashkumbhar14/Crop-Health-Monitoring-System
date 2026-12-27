import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const translations = JSON.parse(readFileSync(new URL('../src/constants/translations.json', import.meta.url)))

test('navigation, accessibility and recovery messages are available in all local languages', () => {
  const labels = [
    'Go back', 'Send message', 'AI Assistant', 'Scan Crop', 'Language', 'Dark Mode', 'Light Mode',
    'Alerts', 'No alerts yet', 'Retry', 'Request failed. Try again.',
    'Satellite check in progress. Try again shortly.', 'Satellite checks are disabled.',
    'AI services are disabled in local mode.', 'Advisor unavailable. Try again later.',
    'Could not get your location. Check permissions and try again.',
    'Camera unavailable. Try Gallery.', 'Could not open the photo. Try another image.',
  ]
  for (const key of labels) {
    for (const language of ['marathi', 'hindi', 'telugu', 'kannada', 'punjabi']) {
      const value = translations[key]?.[language]
      assert.ok(value?.trim() && value !== key, `Missing ${language} translation for ${key}`)
    }
  }
})
