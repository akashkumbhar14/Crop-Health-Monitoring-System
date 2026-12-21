import { useTheme } from '../context/ThemeContext'
import React from 'react'
import { View, StyleSheet } from 'react-native'
import { COLORS, RADIUS } from '../constants/theme'

export default function Card({ children, style }) {
  const { colors } = useTheme()
  return (
    <View style={[styles.card, { backgroundColor: colors.backgroundCard, borderColor: colors.borderLight }, style]}>
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderRadius: RADIUS.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
})
