import { createSessionStore, webSessionStorage } from './sessionStore'

export const sessions = createSessionStore(webSessionStorage(localStorage))
