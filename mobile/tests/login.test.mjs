import test from 'node:test'
import assert from 'node:assert/strict'
import { indianMobile, validPassword } from '../src/services/login.js'

test('pasted Indian numbers keep the full subscriber number', () => {
  for (const input of ['+91 98765 43210', '919876543210', '09876543210', '98765-43210']) {
    assert.equal(indianMobile(input), '9876543210')
  }
  assert.equal(indianMobile('9176543210'), '9176543210')
  assert.equal(indianMobile('98765432101').length, 11)
})

test('new passwords enforce length without counting padding', () => {
  assert.equal(validPassword(' 12345678901 '), false)
  assert.equal(validPassword('a'.repeat(12)), true)
  assert.equal(validPassword('a'.repeat(129)), false)
})
