try {
  const { loginTransport, sendLogin } = await import('./login.js')
  let input = ''
  process.stdin.setEncoding('utf8')
  for await (const chunk of process.stdin) input += chunk
  await sendLogin(loginTransport(process.env), process.env.MAIL_FROM, JSON.parse(input))
} catch (error) {
  // Never print recipient, code, credentials or provider responses.
  process.exitCode = ({ EAUTH: 11, ETIMEDOUT: 12, ECONNECTION: 12, ESOCKET: 12,
    EDNS: 13, EENVELOPE: 14, EMESSAGE: 15, EOAUTH: 17, EPERMISSION: 18, EQUOTA: 19, EGOOGLE: 20, ERR_MODULE_NOT_FOUND: 21, MODULE_NOT_FOUND: 21 })[error.code] || 16
}
