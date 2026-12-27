import PlantLoader from './PlantLoader'
import React from 'react'
import { View, Text, StyleSheet } from 'react-native'
import { useTheme } from '../context/ThemeContext'
import { useLanguage } from '../context/LanguageContext'
import { TYPE, SPACE } from '../constants/theme'
import Button from './Button'

export function StatusPanel({ message, loading, onRetry }) {
  const { colors } = useTheme()
  const { t } = useLanguage()
  return (
    <View accessibilityLiveRegion="polite" style={[styles.box, { backgroundColor: colors.backgroundCard, borderColor: colors.borderLight }]}>
      {loading && <PlantLoader size="large" color={colors.primary} />}
      <Text style={[TYPE.body, { color: colors.textSecondary, textAlign: 'center' }]}>{message || t('Please wait...')}</Text>
      {!loading && onRetry && <Button title={t('Retry')} variant="outline" onPress={onRetry} />}
    </View>
  )
}

export default function LoadingOverlay({ message }) {
  const { colors } = useTheme()
  return (
    <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
      <StatusPanel message={message} loading />
    </View>
  )
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', alignItems: 'center', zIndex: 999 },
  box: { borderRadius: 16, borderWidth: 1, padding: SPACE.xl, alignItems: 'center', minWidth: 180, gap: SPACE.md, marginBottom: SPACE.lg },
})
