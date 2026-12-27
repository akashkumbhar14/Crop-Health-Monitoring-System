import test from 'node:test'
import assert from 'node:assert/strict'
import { loginTransport, sendLogin } from './login.js'
import { sendDigest } from './digest.js'

const env = { EMAIL_OTP_TRANSPORT: 'gmail_api', GMAIL_USER: 'sender@example.org',
  GMAIL_CLIENT_ID: 'client', GMAIL_CLIENT_SECRET: 'secret', GMAIL_REFRESH_TOKEN: 'refresh' }
const email = 'recipient@example.org'

test('Gmail sends Nodemailer MIME for every email type over HTTPS', async t => {
  const transport = loginTransport(env)
  let count = 0
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === 'https://oauth2.googleapis.com/token') {
      assert.equal(options.body.get('refresh_token'), 'refresh')
      return Response.json({ access_token: 'access' })
    }
    assert.equal(url, 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send')
    assert.equal(options.headers.Authorization, 'Bearer access')
    const raw = JSON.parse(options.body).raw
    assert.match(raw, /^[\w-]+$/)
    const mime = Buffer.from(raw, 'base64url').toString()
    assert.match(mime, /From: AgroAssist <sender@example.org>/)
    assert.match(mime, /To: recipient@example.org/)
    assert.match(mime, /multipart\/alternative/)
    assert.doesNotMatch(mime, /secret|refresh/)
    count++
    return Response.json({ id: 'delivered' })
  })
  for (const purpose of ['login', 'reset', 'changed']) {
    await sendLogin(transport, env.GMAIL_USER, { email, purpose, code: '012345', language: 'marathi' })
  }
  await sendDigest(transport, { to: email, language: 'hindi', farms: [{ name: 'North' }] })
  assert.equal(count, 4)
})

test('missing credentials and Google errors fail without exposing provider text', async t => {
  assert.throws(() => loginTransport({ ...env, GMAIL_REFRESH_TOKEN: '' }))
  let status
  t.mock.method(globalThis, 'fetch', async url =>
    url.includes('oauth2') && status !== 400 ? Response.json({ access_token: 'access' })
      : new Response('private provider details', { status }))
  for (const [number, code] of [[400, 'EOAUTH'], [403, 'EPERMISSION'], [429, 'EQUOTA'], [503, 'EGOOGLE']]) {
    status = number
    await assert.rejects(sendLogin(loginTransport(env), env.GMAIL_USER,
      { email, code: '123456' }), { code, message: 'Gmail delivery failed' })
  }
})
