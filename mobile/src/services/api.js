import { authenticatedFetch } from './session'
import { Platform } from 'react-native'
import { API, BASE_URL } from '../constants/api'

export async function farms(draft) {
  const response = await privateRequest(BASE_URL + '/api/v1/farms', {
    method: draft ? 'POST' : 'GET',
    body: draft ? JSON.stringify(draft) : undefined,
  })
  if (!response.ok) {
    const error = new Error('Farm request failed')
    error.status = response.status
    throw error
  }
  return response.json()
}

export async function activateFarm(id) {
  const response = await privateRequest(BASE_URL + '/api/v1/farms/' + id + '/activate', { method: 'PUT' })
  if (!response.ok) throw new Error('Could not select farm')
  return response.json()
}

export async function updateField(id, boundary) {
  const action = boundary ? 'boundary' : 'monitor'
  const response = await privateRequest(BASE_URL + '/api/v1/farms/' + id + '/' + action, {
    method: boundary ? 'PUT' : 'POST',
    body: boundary ? JSON.stringify(boundary) : undefined,
  })
  if (!response.ok) throw Object.assign(new Error(action), { status: response.status })
  return response.json()
}

export async function orders(checkout) {
  const response = await privateRequest(BASE_URL + '/api/v1/orders', {
    method: checkout ? 'POST' : 'GET',
    body: checkout ? JSON.stringify(checkout) : undefined,
  })
  if (!response.ok) throw new Error('Order request failed')
  const data = await response.json()
  if (checkout ? !data.id : !Array.isArray(data)) throw new Error('Invalid receipt')
  return data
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
  const res = await privateRequest(API.COMPLETE_PROFILE, {
    method: 'POST',
    body: JSON.stringify(data),
  })
  return res.json()
}

export const refreshSession = async (refreshToken) => {
  const response = await fetch(API.REFRESH_TOKEN, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: refreshToken }),
  })
  if (response.status === 401 || response.status === 403) return null
  if (!response.ok) throw new Error('Session refresh unavailable')
  return response.json()
}

const storage = Platform.OS === 'web' ? {
  getItem: key => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
} : require('@react-native-async-storage/async-storage').default

export const privateRequest = authenticatedFetch(storage, refreshSession)

export const getMe = async (accessToken) => {
  const res = accessToken
    ? await fetch(API.ME, { headers: { Authorization: 'Bearer ' + accessToken } })
    : await privateRequest(API.ME)
  if (!res.ok && res.status !== 401 && res.status !== 403) throw new Error('Profile unavailable')
  return res.json()
}

export async function fetchPage(resource, after, filters = {}) {
  const params = new URLSearchParams({ limit: '20' })
  if (after) params.set('after', after)
  for (const [key, value] of Object.entries(filters)) {
    if (value != null) params.set(key, String(value))
  }
  const response = await privateRequest(BASE_URL + '/api/v1/' + resource + '/page?' + params)
  if (!response.ok) throw new Error('Page unavailable')
  const page = await response.json()
  if (!Array.isArray(page.items)) throw new Error('Invalid page')
  return page
}

export const predictDisease = async (imageUri, plantName, userQuery, language, webFile, farmId) => {
  const formData = new FormData()
  if (Platform.OS === 'web') {
    const file = webFile || await (await fetch(imageUri)).blob()
    formData.append('file', file, file.name || 'crop.jpg')
  } else {
    formData.append('file', { uri: imageUri, type: 'image/jpeg', name: 'crop.jpg' })
  }
  if (farmId) formData.append('farm_id', farmId)
  formData.append('plant_name', plantName)
  formData.append('user_query', userQuery || 'Analyze this crop image')
  formData.append('language', language || 'english')

  const res = await privateRequest(API.PREDICT, {
    method: 'POST',
    body: formData,
  })
  return res.json()
}

export const sendChatMessage = async (message, plantName, language, sessionId) => {
  const res = await privateRequest(API.CHAT, {
    method: 'POST',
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
  const res = await privateRequest(API.CHAT_MEMORY)
  return res.json()
}

export const clearChatMemory = async () => {
  const res = await privateRequest(API.CHAT_MEMORY, { method: 'DELETE' })
  return res.json()
}

export async function saveLanguage(language) {
  const response = await privateRequest(API.ME, {
    method: 'PUT', body: JSON.stringify({ language }),
  })
  const data = await response.json()
  if (!response.ok || data.language !== language) throw new Error('Failed to update profile')
  return data
}

export async function community(payload, id) {
  const url = BASE_URL + '/api/v1/community' + (id ? '/' + id + '/review' : '')
  const response = await privateRequest(url, {
    method: payload ? 'POST' : 'GET',
    body: payload ? JSON.stringify(payload) : undefined,
  })
  if (!response.ok) throw new Error('Community unavailable')
  return response.json()
}

export async function getImagery(id, [longitude, latitude], vegetation) {
  const res = await privateRequest(BASE_URL + '/api/v1/farms/' + id + '/imagery', {
    method: 'POST', body: JSON.stringify({ longitude, latitude, vegetation }),
  })
  if (!res.ok) throw Object.assign(new Error('Imagery unavailable'), { status: res.status })
  return res.json()
}
