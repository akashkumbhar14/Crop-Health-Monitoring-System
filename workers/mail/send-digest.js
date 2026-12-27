import { formatDigest } from './digest.js'
import { loginTransport } from './login.js'

try {
  let input = ''
  process.stdin.setEncoding('utf8')
  for await (const chunk of process.stdin) input += chunk
  const data = JSON.parse(input)
  if (process.argv.includes('--send')) {
    if (typeof data.to !== 'string' || !/^[^\s@,;<>"]+@[^\s@,;<>"]+$/u.test(data.to)) throw Error()
    const { subject, text, html } = formatDigest(data)
    await loginTransport(process.env).sendMail({
      from: { name: 'AgroAssist', address: process.env.MAIL_FROM },
      to: { address: data.to }, subject, text, html,
    })
  } else {
    process.stdout.write(JSON.stringify(formatDigest(data)))
  }
} catch {
  process.exitCode = 1
}
