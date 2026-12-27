import test from 'node:test'
import assert from 'node:assert/strict'
import { loginTransport, sendLogin } from './login.js'

import nodemailer from 'nodemailer'

const login = { email: 'test@example.org', code: '000123', language: 'marathi' }
test('SMTP mode requires encryption and valid configuration', () => {
  assert.throws(() => loginTransport({ EMAIL_OTP_TRANSPORT: 'disabled' }))
  assert.throws(() => loginTransport({ EMAIL_OTP_TRANSPORT: 'smtp' }))
  for (const port of [465, 587]) {
    const client = loginTransport({ EMAIL_OTP_TRANSPORT: 'smtp', SMTP_USER: 'demo',
      SMTP_PASS: 'test', SMTP_HOST: 'smtp.example.org', SMTP_PORT: port })
    assert.equal(client.options.requireTLS, true)
    assert.equal(client.options.secure, port === 465)
    client.close()
  }
})
test('Nodemailer formats one localized verification or reset code', async () => {
  const client = nodemailer.createTransport({ jsonTransport: true })
  for (const purpose of ['login', 'reset']) {
    const { message } = await sendLogin(client, 'app@example.org', { ...login, purpose })
    const mail = JSON.parse(message)
    assert.deepEqual(mail.to.map(x => x.address), [login.email])
    assert.match(mail.text, /000123/)
    assert.match(mail.subject, purpose === 'reset' ? /पासवर्ड/ : /प्रवेश/)
  }
  assert.throws(() => sendLogin(client, 'app@example.org', { ...login, email: 'a@b.co,c@d.co' }))
  await assert.rejects(sendLogin({ sendMail: async () => { throw Error('failed') } }, 'app@example.org', login))
})

test('password change notification contains no login code', async () => {
  const client = nodemailer.createTransport({ jsonTransport: true })
  const { message } = await sendLogin(client, 'app@example.org', { ...login, purpose: 'changed' })
  assert.doesNotMatch(JSON.parse(message).text, /000123/)
})
