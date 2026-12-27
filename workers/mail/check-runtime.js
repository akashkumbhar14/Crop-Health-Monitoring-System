// Validate deployment before accepting traffic. No credentials or network needed.
import { existsSync } from 'node:fs'
import { loginTransport, sendLogin } from './login.js'

if (Number(process.versions.node.split('.')[0]) < 20 ||
    !existsSync(new URL('./send-login.js', import.meta.url)) ||
    typeof loginTransport !== 'function' || typeof sendLogin !== 'function') {
  throw Error('Mail worker requires Node 20+ and the complete workers/mail directory')
}
console.log('AgroAssist mail worker dependencies ready on Node', process.version)
