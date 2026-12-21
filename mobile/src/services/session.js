// Retry only a rejected access token. Never replay an ambiguous network failure.
export function authenticatedFetch(storage, refresh, request = fetch) {
  let pending
  async function renew(token) {
    const refreshToken = await storage.getItem('refresh_token')
    if (!refreshToken || await storage.getItem('access_token') !== token) return null
    const session = await refresh(refreshToken)
    if (!session?.access_token || !session.refresh_token ||
        await storage.getItem('access_token') !== token ||
        await storage.getItem('refresh_token') !== refreshToken) return null
    await storage.setItem('refresh_token', session.refresh_token)
    await storage.setItem('access_token', session.access_token)
    return session.access_token
  }

  return async (url, options = {}) => {
    const token = await storage.getItem('access_token')
    const send = value => request(url, {
      ...options,
      headers: {
        ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...options.headers,
        ...(value ? { Authorization: 'Bearer ' + value } : {}),
      },
    })
    const response = await send(token)
    if (!token || response.status !== 401) return response
    if (pending?.token !== token) {
      const promise = renew(token).finally(() => {
        if (pending?.promise === promise) pending = null
      })
      pending = { token, promise }
    }
    const next = await pending.promise
    return next && await storage.getItem('access_token') === next ? send(next) : response
  }
}
