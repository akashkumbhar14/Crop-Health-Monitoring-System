import React, { createContext, useContext, useState, useEffect } from 'react'
import { Alert } from 'react-native'
import { sessions } from '../services/authStorage'
import { getMe } from '../services/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [farmer, setFarmer] = useState(null)
  const [token, setToken] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    const unsubscribe = sessions.subscribe(pair => {
      setToken(pair?.access_token ?? null)
      if (!pair) setFarmer(null)
    })
    async function restore() {
      try {
        const stored = await sessions.read()
        if (!stored) return
        const profile = await getMe()
        const current = await sessions.read()
        if (!active || current?.generation !== stored.generation) return
        if (!profile?.id) {
          await sessions.replace(current, null)
          return
        }
        setToken(current.access_token)
        setFarmer(profile)
      } catch {
        // Preserve the saved session on a temporary network or storage error.
      } finally {
        if (active) setLoading(false)
      }
    }
    restore()
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  const login = async (accessToken, refreshToken) => {
    const profile = await getMe(accessToken)
    if (!profile?.id) throw new Error('Unable to load farmer profile')
    await sessions.login({ access_token: accessToken, refresh_token: refreshToken })
    setFarmer(profile)
  }

  const logout = async () => {
    try {
      await sessions.logout()
    } catch {
      Alert.alert('AgroAssist', 'Could not clear the saved session. Please try logging out again.')
    }
  }

  const updateFarmer = data => setFarmer(prev => prev && ({ ...prev, ...data }))

  return (
    <AuthContext.Provider value={{ farmer, token, loading, login, logout, updateFarmer }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
