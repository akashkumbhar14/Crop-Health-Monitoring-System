const SESSION_KEY = 'agroassist.session'
const LEGACY_KEYS = ['access_token', 'refresh_token']

function tokenPair(value) {
  const { access_token, refresh_token } = value || {}
  if (typeof access_token !== 'string' || !access_token ||
      typeof refresh_token !== 'string' || !refresh_token) return null
  return { access_token, refresh_token }
}

export function nativeSessionStorage(secure, legacy) {
  let migrated = false
  return {
    async read() {
      let raw = await secure.getItemAsync(SESSION_KEY)
      if (!migrated) {
        const old = Object.fromEntries(await legacy.multiGet(LEGACY_KEYS))
        const pair = tokenPair(old)
        if (raw == null && pair) {
          raw = JSON.stringify(pair)
          await secure.setItemAsync(SESSION_KEY, raw)
          if (await secure.getItemAsync(SESSION_KEY) !== raw) {
            throw new Error('Session migration failed')
          }
        }
        // A secure record wins if the app stopped before legacy cleanup.
        await legacy.multiRemove(LEGACY_KEYS)
        migrated = true
      }
      if (raw == null) return null
      try {
        const pair = tokenPair(JSON.parse(raw))
        if (pair) return pair
      } catch {
        // A damaged record cannot establish an authenticated session.
      }
      await secure.deleteItemAsync(SESSION_KEY)
      return null
    },
    async write(pair) {
      if (!migrated) {
        await legacy.multiRemove(LEGACY_KEYS)
        migrated = true
      }
      if (pair) await secure.setItemAsync(SESSION_KEY, JSON.stringify(pair))
      else await secure.deleteItemAsync(SESSION_KEY)
    },
  }
}

export function webSessionStorage(storage) {
  return {
    read: () => tokenPair({
      access_token: storage.getItem('access_token'),
      refresh_token: storage.getItem('refresh_token'),
    }),
    write(pair) {
      for (const key of LEGACY_KEYS) {
        if (pair) storage.setItem(key, pair[key])
        else storage.removeItem(key)
      }
    },
  }
}

// Serialize local mutations only. Network requests never hold this queue.
export function createSessionStore(storage) {
  let tail = Promise.resolve()
  let generation = 0
  const listeners = new Set()
  function run(operation) {
    const result = tail.then(operation)
    tail = result.catch(() => {})
    return result
  }
  async function save(value, newSession) {
    const pair = tokenPair(value)
    if (value !== null && !pair) throw new Error('Incomplete session')
    await storage.write(pair)
    if (newSession || !pair) generation++
    for (const listener of listeners) listener(pair)
    return pair
  }
  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    read: () => run(async () => {
      const pair = await storage.read()
      return pair && { ...pair, generation }
    }),
    login: pair => run(() => save(pair, true)),
    logout: () => run(() => save(null, true)),
    replace: (expected, next) => run(async () => {
      const current = await storage.read()
      if (generation !== expected.generation || current?.access_token !== expected.access_token ||
          current?.refresh_token !== expected.refresh_token) return null
      return save(next, false)
    }),
  }
}
