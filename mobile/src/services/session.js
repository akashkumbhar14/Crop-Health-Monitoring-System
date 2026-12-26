// Retry only a rejected access token. Never replay an ambiguous network failure.
export function authenticatedFetch(sessions, refresh, request = fetch) {
  let pending
  async function renew(session) {
    const next = await refresh(session.refresh_token)
    // A rejected refresh returns null. A temporary outage throws and preserves storage.
    return sessions.replace(session, next)
  }

  return async (url, options = {}) => {
    const session = await sessions.read()
    const send = value => request(url, {
      ...options,
      headers: {
        ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...options.headers,
        ...(value ? { Authorization: 'Bearer ' + value } : {}),
      },
    })
    const response = await send(session?.access_token)
    if (!session || response.status !== 401) return response

    const current = await sessions.read()
    if (current?.generation !== session.generation || current.access_token !== session.access_token ||
        current.refresh_token !== session.refresh_token) return response
    if (pending?.generation !== session.generation || pending.token !== session.access_token) {
      const promise = renew(session).finally(() => {
        if (pending?.promise === promise) pending = null
      })
      pending = { generation: session.generation, token: session.access_token, promise }
    }
    const next = await pending.promise
    if (!next) return response
    const latest = await sessions.read()
    if (latest?.generation !== session.generation || latest.access_token !== next.access_token) return response
    const retry = await send(next.access_token)
    if (retry.status === 401) await sessions.replace(latest, null)
    return retry
  }
}
