import React from 'react'
import { Pressable, Text, View } from 'react-native'
import { useLanguage } from '../../context/LanguageContext'
import { useTheme } from '../../context/ThemeContext'
import { TYPE } from '../../constants/theme'
import { satelliteStatus } from './satellite'

export default function SatelliteSummary({ farm, now, open }) {
  const { t, locale } = useLanguage()
  const { colors } = useTheme()
  const status = satelliteStatus(farm, now)
  const { latest, previous, change, decline } = status
  const ink = { color: colors.textPrimary }
  const secondary = { color: colors.textSecondary }
  const date = value => new Date(value + 'T12:00:00').toLocaleDateString(locale, { day: 'numeric', month: 'short' })
  return (
    <View style={{ backgroundColor: colors.backgroundCard, borderColor: colors.borderLight, borderWidth: 1,
      padding: 20, borderRadius: 20, flexGrow: 1, gap: 12, justifyContent: 'space-between' }}>
      <Text style={[TYPE.heading, ink]}>{t('Satellite monitoring')}</Text>
      {latest && <View>
        <Text style={[TYPE.caption, secondary]}>Sentinel-2 · {date(latest.date)}</Text>
        <Text style={[TYPE.title, ink]}>NDVI {latest.ndvi.toLocaleString(locale)}</Text>
        <Text style={[TYPE.body, secondary]}>{latest.coverage.toLocaleString(locale)}% {t('usable area')}</Text>
      </View>}
      <View style={{ padding: 12, gap: 4, borderRadius: 12, backgroundColor: colors.surface }}>
        {previous && <Text style={[TYPE.label, ink]}>
          {date(previous.date)} → {date(latest.date)} · {change > 0 ? '+' : ''}{(change / 1000).toLocaleString(locale)}
        </Text>}
        <Text style={[TYPE.body, decline ? { color: colors.error } : secondary]}>{t(status.message)}</Text>
      </View>
      <Pressable accessibilityRole="button" onPress={open} style={{ minHeight: 44, justifyContent: 'center' }}>
        <Text style={[TYPE.label, { color: colors.primary }]}>{t(status.action)} →</Text>
      </Pressable>
    </View>
  )
}
