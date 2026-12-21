import React, { createContext, useContext, useEffect, useState } from 'react'
import { Alert, Platform } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useAuth } from './AuthContext'
import translations from '../constants/translations.json'

import { saveLanguage } from '../services/api'

export const LANGUAGES = [
  { label: 'English', value: 'english' },
  { label: 'मराठी', value: 'marathi' },
  { label: 'हिंदी', value: 'hindi' },
]

const Locale = createContext(null)
const locales = { english: 'en-IN', marathi: 'mr-IN', hindi: 'hi-IN' }

export function translate(language, text) {
  return translations[text]?.[language] ?? text
}

export function LanguageProvider({ children }) {
  const { farmer, updateFarmer } = useAuth()
  const [changing, setChanging] = useState(false)
  const [saved, setSaved] = useState('english')
  const profile = farmer?.is_profile_complete && farmer.language
  const language = locales[profile] ? profile : saved
  useEffect(() => {
    let mounted = true
    if (locales[profile]) {
      setSaved(profile)
      AsyncStorage.setItem('app_language', profile).catch(console.warn)
    } else {
      AsyncStorage.getItem('app_language').then(value => {
        if (mounted && locales[value]) setSaved(value)
      }).catch(console.warn)
    }
    return () => { mounted = false }
  }, [profile])
  useEffect(() => {
    if (Platform.OS === 'web') document.documentElement.lang = locales[language]
  }, [language])
  async function changeLanguage(value) {
    if (changing || value === language || !locales[value]) return
    setChanging(true)
    try {
      if (profile) updateFarmer(await saveLanguage(value))
      else {
        await AsyncStorage.setItem('app_language', value)
        setSaved(value)
      }
    } finally {
      setChanging(false)
    }
  }

  return <Locale.Provider value={{ language, changeLanguage, changing }}>{children}</Locale.Provider>
}

export function useLanguage(override) {
  const { language: current, changeLanguage, changing } = useContext(Locale)
  const language = override || current
  const t = text => translate(language, text)
  function notify(title, message, actions, selected = language) {
    const local = text => translate(selected, text)
    const buttons = actions?.map(button => ({ ...button, text: local(button.text) }))
    if (Platform.OS !== 'web') return Alert.alert(local(title), local(message), buttons)
    if (buttons) {
      if (window.confirm(local(message))) buttons.find(button => button.style !== 'cancel')?.onPress?.()
    } else window.alert(local(message))
  }
  return { language, changeLanguage, changing, locale: locales[language], t, notify }
}
