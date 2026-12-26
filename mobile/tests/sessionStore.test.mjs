import test from 'node:test'
import assert from 'node:assert/strict'
import { createSessionStore, nativeSessionStorage } from '../src/services/sessionStore.js'

const pair = { access_token: 'access', refresh_token: 'refresh' }

function fixture() {
  const plain = new Map(Object.entries({ ...pair, app_language: 'marathi' }))
  const encrypted = new Map()
  const legacy = {
    multiGet: async keys => keys.map(key => [key, plain.get(key)]),
    multiRemove: async keys => keys.forEach(key => plain.delete(key)),
  }
  const secure = {
    getItemAsync: async key => encrypted.get(key),
    setItemAsync: async (key, value) => encrypted.set(key, value),
    deleteItemAsync: async key => encrypted.delete(key),
  }
  const start = () => createSessionStore(nativeSessionStorage(secure, legacy))
  return { plain, encrypted, secure, start }
}

test('migration preserves preferences and restart restores both tokens until logout', async () => {
  const { plain, encrypted, start } = fixture()
  assert.equal((await start().read()).access_token, 'access')
  assert.deepEqual([...plain], [['app_language', 'marathi']])
  assert.equal(encrypted.size, 1)
  const restarted = start()
  assert.equal((await restarted.read()).refresh_token, 'refresh')
  await restarted.logout()
  assert.equal(await start().read(), null)
  assert.equal(encrypted.size, 0)
})

test('failed secure write cannot authenticate or lose the legacy pair', async () => {
  const { plain, secure, start } = fixture()
  secure.setItemAsync = async () => { throw new Error('locked') }
  await assert.rejects(start().read(), /locked/)
  assert.equal(plain.get('access_token'), 'access')
  assert.equal(plain.get('refresh_token'), 'refresh')
})

test('a secure session wins after interrupted legacy cleanup', async () => {
  const { plain, start } = fixture()
  await start().login({ ...pair, access_token: 'current' })
  plain.set('access_token', 'stale')
  plain.set('refresh_token', 'stale')
  assert.equal((await start().read()).access_token, 'current')
  assert.equal(plain.size, 1)
})

test('migration requires a successful readback before removing legacy credentials', async () => {
  const { plain, secure, start } = fixture()
  secure.getItemAsync = async () => null
  await assert.rejects(start().read(), /migration failed/)
  assert.equal(plain.get('access_token'), 'access')
  assert.equal(plain.get('refresh_token'), 'refresh')
})

test('corrupt secure data cannot revive a stale legacy login', async () => {
  const { plain, encrypted, start } = fixture()
  encrypted.set('agroassist.session', '{')
  assert.equal(await start().read(), null)
  assert.equal(encrypted.size, 0)
  assert.equal(plain.size, 1)
})

test('incomplete legacy credentials are discarded', async () => {
  const { plain, start } = fixture()
  plain.delete('refresh_token')
  assert.equal(await start().read(), null)
  assert.equal(plain.size, 1)
})

test('logout queued during a secure write leaves no session on restart', async () => {
  const { secure, start } = fixture()
  const sessions = start()
  const previous = await sessions.read()
  const write = secure.setItemAsync
  let logout
  secure.setItemAsync = async (...args) => {
    logout = sessions.logout()
    await write(...args)
  }
  await sessions.replace(previous, { ...pair, access_token: 'new' })
  await logout
  assert.equal(await start().read(), null)
})
