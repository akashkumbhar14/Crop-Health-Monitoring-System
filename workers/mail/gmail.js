import nodemailer from 'nodemailer'

function failure(code) {
  return Object.assign(new Error('Gmail delivery failed'), { code })
}

async function post(url, body, headers, auth = false) {
  let response
  try {
    response = await fetch(url, {
      method: 'POST', body, headers, redirect: 'error', signal: AbortSignal.timeout(8000),
    })
    if (response.ok) return await response.json()
  } catch {
    throw failure('EGOOGLE')
  }
  if (response.status === 429) throw failure('EQUOTA')
  if (response.status >= 500) throw failure('EGOOGLE')
  throw failure(auth || response.status === 401 ? 'EOAUTH' : 'EPERMISSION')
}

// Nodemailer builds the same localized MIME message for both delivery paths.
export function gmailTransport(env) {
  const { GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, GMAIL_USER } = env
  if (![GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, GMAIL_USER].every(v => v?.trim())
    || !/^[^\s@,;<>"]+@[^\s@,;<>"]+$/u.test(GMAIL_USER)) throw Error('Incomplete Gmail configuration')
  const composer = nodemailer.createTransport({
    streamTransport: true, buffer: true, newline: 'windows',
    disableFileAccess: true, disableUrlAccess: true,
  })
  return {
    async sendMail(message) {
      const { message: mime } = await composer.sendMail({
        ...message, from: { name: 'AgroAssist', address: GMAIL_USER },
      })
      const token = await post('https://oauth2.googleapis.com/token', new URLSearchParams({
        client_id: GMAIL_CLIENT_ID, client_secret: GMAIL_CLIENT_SECRET,
        refresh_token: GMAIL_REFRESH_TOKEN, grant_type: 'refresh_token',
      }), { 'Content-Type': 'application/x-www-form-urlencoded' }, true)
      if (!token?.access_token) throw failure('EOAUTH')
      const sent = await post('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
        JSON.stringify({ raw: mime.toString('base64url') }),
        { Authorization: 'Bearer ' + token.access_token, 'Content-Type': 'application/json' })
      if (!sent?.id) throw failure('EGOOGLE')
      return { messageId: sent.id }
    },
  }
}
