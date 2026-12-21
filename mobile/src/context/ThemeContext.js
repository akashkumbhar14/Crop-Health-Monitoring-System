import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { COLORS, DARK } from '../constants/theme'
import { Platform, StyleSheet } from 'react-native'

const ThemeContext = createContext({ dark: false })

async function readTheme() {
  if (Platform.OS === 'web') return localStorage.getItem('dark_mode')
  return require('@react-native-async-storage/async-storage').default.getItem('dark_mode')
}

async function writeTheme(value) {
  if (Platform.OS === 'web') return localStorage.setItem('dark_mode', value)
  return require('@react-native-async-storage/async-storage').default.setItem('dark_mode', value)
}

export function ThemeProvider({ children }) {
  const [dark, setDark] = useState(false)
  useEffect(() => { readTheme().then(value => setDark(value === 'true')).catch(() => {}) }, [])
  const setDarkMode = value => {
    setDark(value)
    writeTheme(String(value)).catch(() => {})
  }
  return <ThemeContext.Provider value={{ dark, setDarkMode, colors: dark ? DARK : COLORS }}>{children}</ThemeContext.Provider>
}

export const useTheme = () => useContext(ThemeContext)

// Older screens use static styles. Map their named roles while they migrate to useTheme().
const overrides = {
  '#EFF6EE': DARK.background, '#F7FAF6': DARK.background, '#F5F7F5': DARK.background,
  '#FAFFFE': DARK.backgroundCard, '#FFF': DARK.backgroundCard, '#FFFFFF': DARK.backgroundCard,
  '#E8F5E9': DARK.surface, '#C8E6C9': DARK.surface, '#E4F3E9': DARK.surface,
  '#F1F8E9': DARK.surface, '#F0FAF0': DARK.surface, '#F5F5F5': DARK.surface,
  [COLORS.errorLight]: DARK.errorLight, [COLORS.warningLight]: DARK.warningLight,
}

export function useThemedStyles(base) {
  const { dark } = useTheme()
  return useMemo(() => {
    if (!dark) return base
    const styles = {}
    for (const [name, original] of Object.entries(base)) {
      const style = { ...original }
      const bg = style.backgroundColor?.toUpperCase()
      if (overrides[bg]) style.backgroundColor = overrides[bg]
      if (typeof style.color === 'string' && style.color.startsWith('#')) {
        const color = style.color.toUpperCase()
        if ([COLORS.error, '#C62828', '#E53935', '#FF5252'].includes(color)) style.color = DARK.error
        else if ([COLORS.primary, COLORS.primaryMid, '#2E6B2E', '#1B5E20'].includes(color)) style.color = DARK.primary
        else if ([COLORS.textMuted, COLORS.textSecondary, '#4A6741', '#7A8B75', '#666', '#888'].includes(color)) style.color = DARK.textMuted
        else if (!['#FFF', '#FFFFFF', '#AED581'].includes(color)) style.color = DARK.textPrimary
      }
      for (const key of Object.keys(style)) {
        if (/^border.*Color$/.test(key) && style[key] !== 'transparent') style[key] = DARK.border
      }
      styles[name] = style
    }
    return StyleSheet.create(styles)
  }, [base, dark])
}
