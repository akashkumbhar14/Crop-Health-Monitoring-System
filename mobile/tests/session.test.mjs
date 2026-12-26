import test from 'node:test'
import assert from 'node:assert/strict'
import { authenticatedFetch } from '../src/services/session.js'
import { createSessionStore, webSessionStorage } from '../src/services/sessionStore.js'

function setup(renew) {
  const values = new Map([['access_token', 'old'], ['refresh_token', 'refresh']])
  const storage = webSessionStorage({
    getItem: key => values.get(key),
    setItem: (k, v) => values.set(k, v),
    removeItem: key => values.delete(key),
  })
  const sessions = createSessionStore(storage)
  const request = async (_, { headers }) => ({ status: headers.Authorization === 'Bearer new' ? 200 : 401 })
  return { values, sessions, send: authenticatedFetch(sessions, renew, request) }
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

test('a rejected refresh removes the expired session', async () => {
  const { values, send } = setup(async () => null)
  assert.equal((await send('/farms')).status, 401)
  assert.equal(values.size, 0)
})

test('temporary refresh failure keeps the existing credentials', async () => {
  const { values, send } = setup(async () => { throw new Error('offline') })
  await assert.rejects(send('/farms'), /offline/)
  assert.equal(values.get('access_token'), 'old')
  assert.equal(values.get('refresh_token'), 'refresh')
})

test('a delayed refresh cannot replace another login or replay under it', async () => {
  const { sessions, send } = setup(async () => {
    await sessions.logout()
    await sessions.login({ access_token: 'other', refresh_token: 'other-refresh' })
    return { access_token: 'new', refresh_token: 'rotated' }
  })
  assert.equal((await send('/orders')).status, 401)
  assert.equal((await sessions.read()).access_token, 'other')
})

test('second 401 ends the session without an infinite retry', async () => {
  const { sessions, send } = setup(async () => ({ access_token: 'expired', refresh_token: 'r' }))
  const changes = []
  sessions.subscribe(value => changes.push(value))
  assert.equal((await send('/me')).status, 401)
  assert.equal(changes.at(-1), null)
  assert.equal(await sessions.read(), null)
})
