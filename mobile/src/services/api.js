import { Platform } from 'react-native'
import { API, BASE_URL } from '../constants/api'

export async function orders(checkout) {
  const response = await fetch(BASE_URL + '/api/v1/orders', {
    method: checkout ? 'POST' : 'GET',
    headers: await authHeaders(),
    body: checkout ? JSON.stringify(checkout) : undefined,
  })
  if (!response.ok) throw new Error('Order request failed')
  const data = await response.json()
  if (checkout ? !data.id : !Array.isArray(data)) throw new Error('Invalid receipt')
  return data
}

const getToken = async () => {
  if (Platform.OS === 'web') return localStorage.getItem('access_token')
  const AsyncStorage = require('@react-native-async-storage/async-storage').default
  return AsyncStorage.getItem('access_token')
}

const authHeaders = async () => {
  const token = await getToken()
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }
}

export const sendOTP = async (phone) => {
  const res = await fetch(API.SEND_OTP, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone }),
  })
  if (!res.ok) return { status: res.status }
  return res.json()
}

export const verifyOTP = async (phone, otp) => {
  const res = await fetch(API.VERIFY_OTP, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, otp }),
  })
  if (!res.ok) return { status: res.status }
  return res.json()
}

export const completeProfile = async (data) => {
  const headers = await authHeaders()
  const res = await fetch(API.COMPLETE_PROFILE, {
    method: 'POST',
    headers,
    body: JSON.stringify(data),
  })
  return res.json()
}

export const refreshSession = async (refreshToken) => {
  const response = await fetch(API.REFRESH_TOKEN, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: refreshToken }),
  })
  return response.ok ? response.json() : null
}

export const getMe = async (accessToken) => {
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : await authHeaders()
  const res = await fetch(API.ME, { headers })
  return res.json()
}

export const predictDisease = async (imageUri, plantName, userQuery, language, webFile) => {
  const token = await getToken()
  const formData = new FormData()
  if (Platform.OS === 'web') {
    const file = webFile || await (await fetch(imageUri)).blob()
    formData.append('file', file, file.name || 'crop.jpg')
  } else {
    formData.append('file', { uri: imageUri, type: 'image/jpeg', name: 'crop.jpg' })
  }
  formData.append('plant_name', plantName)
  formData.append('user_query', userQuery || 'Analyze this crop image')
  formData.append('language', language || 'english')

  const res = await fetch(API.PREDICT, {
    method: 'POST',
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: formData,
  })
  return res.json()
}

export const sendChatMessage = async (message, plantName, language, sessionId) => {
  const headers = await authHeaders()
  const res = await fetch(API.CHAT, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      message,
      plant_name: plantName || null,
      language: language || 'english',
      session_id: sessionId || null,
    }),
  })
  return res.json()
}

export const getChatMemory = async () => {
  const headers = await authHeaders()
  const res = await fetch(API.CHAT_MEMORY, { headers })
  return res.json()
}

export const clearChatMemory = async () => {
  const headers = await authHeaders()
  const res = await fetch(API.CHAT_MEMORY, { method: 'DELETE', headers })
  return res.json()
}

export async function saveLanguage(language) {
  const response = await fetch(API.ME, {
    method: 'PUT', headers: await authHeaders(), body: JSON.stringify({ language }),
  })
  const data = await response.json()
  if (!response.ok || data.language !== language) throw new Error('Failed to update profile')
  return data
}
