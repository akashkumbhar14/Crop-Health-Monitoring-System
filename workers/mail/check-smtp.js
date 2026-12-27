import { loginTransport } from './login.js'

if (!process.env.SMTP_PASS || !process.env.MAIL_FROM) {
  console.error('Fill SMTP_PASS and MAIL_FROM in backend/.env before testing.')
  process.exitCode = 1
} else {
  let transport
  try {
    transport = loginTransport(process.env)
    await transport.verify()
    console.log('SMTP connection and authentication succeeded. No email was sent.')
  } catch (error) {
    console.error(error.code === 'EAUTH'
      ? 'SMTP authentication failed. Check the mailbox and app password.'
      : 'SMTP unavailable. Check the transport, host, port and network.')
    process.exitCode = 1
  } finally {
    transport?.close()
  }
}
