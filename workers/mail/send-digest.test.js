import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'

test('daily worker uses SMTP environment and sends localized farm data without a network call', () => {
  const script = `
    import nodemailer from 'nodemailer'
    import assert from 'node:assert/strict'
    let sent = false
    nodemailer.createTransport = options => {
      assert.equal(options.host, 'smtp.example.org')
      assert.equal(options.port, 587)
      return { sendMail: async mail => {
        assert.equal(mail.to.address, 'test@example.org')
        assert.match(mail.text, /North/)
        assert.match(mail.html, /0.42/)
        assert.match(mail.subject, /[\\u0900-\\u097f]/)
        sent = true
      }}
    }
    process.argv.push('--send')
    await import('./send-digest.js')
    assert.ok(sent)
  `
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: new URL('.', import.meta.url),
    env: { ...process.env, EMAIL_OTP_TRANSPORT: 'smtp', SMTP_HOST: 'smtp.example.org',
      SMTP_PORT: '587', SMTP_USER: 'test', SMTP_PASS: 'fake', MAIL_FROM: 'sender@example.org' },
    input: JSON.stringify({ to: 'test@example.org', language: 'marathi',
      farms: [{ name: 'North', reading: { ndvi: 0.42, date: '2026-12-27' } }] }),
  })
  assert.equal(result.status, 0, result.stderr.toString())
})
