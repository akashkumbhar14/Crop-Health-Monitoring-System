import test from 'node:test'
import assert from 'node:assert/strict'
import { authenticatedFetch } from '../src/services/session.js'

function setup(renew) {
  const values = new Map([['access_token', 'old'], ['refresh_token', 'refresh']])
  const storage = { getItem: key => values.get(key), setItem: (k, v) => values.set(k, v) }
  const request = async (_, { headers }) => ({ status: headers.Authorization === 'Bearer new' ? 200 : 401 })
  return { values, send: authenticatedFetch(storage, renew, request) }
}

test('concurrent unauthorized requests share a single refresh', async () => {
  let calls = 0
  const { send } = setup(async () => {
    calls++
    return { access_token: 'new', refresh_token: 'rotated' }
  })
  const results = await Promise.all([send('/orders'), send('/farms')])
  assert.deepEqual(results.map(r => r.status), [200, 200])
  assert.equal(calls, 1)
})

test('logging out during refresh cannot restore the session', async () => {
  const { values, send } = setup(async () => {
    values.clear()
    return { access_token: 'new', refresh_token: 'rotated' }
  })
  assert.equal((await send('/farms')).status, 401)
  assert.equal(values.size, 0)
})
