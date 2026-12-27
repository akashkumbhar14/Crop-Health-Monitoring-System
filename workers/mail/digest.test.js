import test from 'node:test'
import assert from 'node:assert/strict'
import nodemailer from 'nodemailer'
import { sendDigest } from './digest.js'

const transport = nodemailer.createTransport({ jsonTransport: true })
const report = {
  from: 'app@example.org', to: 'owner@example.org',
  farms: [{ name: 'North', reading: { date: '2026-01-01', ndvi: 0.42 }, declined: true },
    { name: 'South' }],
}

test('Nodemailer builds one dated digest per owner in each profile language', async () => {
  const subjects = new Set()
  for (const language of ['english', 'marathi', 'hindi', 'kannada', 'telugu', 'punjabi']) {
    const result = await sendDigest(transport, { ...report, language })
    assert.deepEqual(result.envelope.to, [report.to])
    const message = JSON.parse(result.message)
    subjects.add(message.subject)
    if (language === 'punjabi') assert.match(message.text, /ਖੇਤ ਦੀ ਜਾਂਚ ਕਰੋ/)
    assert.match(message.text, /North — 2026-01-01 · NDVI 0.42/)
    assert.match(message.text, /South/)
    if (language === 'marathi') assert.match(message.text, /पाहणी करा/)
  }
  assert.equal(subjects.size, 6)
})

test('rejects multiple recipients', () => {
  assert.throws(() => sendDigest(transport, { ...report, to: 'a@example.org,b@example.org' }))
})
