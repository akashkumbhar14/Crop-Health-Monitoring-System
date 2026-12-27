import { loginTransport, sendLogin } from './login.js'

try {
  let input = ''
  process.stdin.setEncoding('utf8')
  for await (const chunk of process.stdin) input += chunk
  await sendLogin(loginTransport(process.env), process.env.MAIL_FROM, JSON.parse(input))
} catch {
  // Never print recipient, code, credentials or provider responses.
  process.exitCode = 1
}
