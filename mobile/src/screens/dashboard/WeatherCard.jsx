import PlantLoader from '../../components/PlantLoader'
import React, { useState } from 'react'
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { useLanguage } from '../../context/LanguageContext'
import { useTheme } from '../../context/ThemeContext'
import { TYPE } from '../../constants/theme'
import Icon from '../../components/Icon'
import { StatusPanel } from '../../components/LoadingOverlay'
import { weatherCondition } from './data'

export default function WeatherCard({ dashboard, mapFarm }) {
  const { weather, point, locate, locating, denied, canLocate, farmName, blocked } = dashboard
  const { t, locale } = useLanguage()
  const { colors } = useTheme()
  const [selected, select] = useState(null)
  React.useEffect(() => select(null), [weather.data])
  const { data } = weather
  const day = data?.days.find(d => d.date === selected) || data?.days[0]
  const current = day === data?.days[0]
  const [icon, label] = weatherCondition(current ? data?.code : day?.code)
  const number = (n, unit) => Number.isFinite(n) ? Math.round(n).toLocaleString(locale) + unit : '—'
  const muted = { color: colors.textMuted }
  const ink = { color: colors.textPrimary }
  const primary = { color: colors.primary }
  const tone = name => name === 'sun' ? colors.warning : colors.primary
  return (
    <View style={[s.card, { backgroundColor: colors.backgroundCard, borderColor: colors.borderLight }]}>
      <View style={s.row}>
        <Text style={[TYPE.heading, ink]}>{t('Weather')}</Text>
        <View style={s.location}>
          <Icon name="pin" color={colors.textMuted} size={15} />
          <Text style={[TYPE.caption, muted, s.shrink]}>{farmName || (point ? t(point.source) : t('No location'))}</Text>
        </View>
      </View>
      {point && <Text style={[TYPE.caption, muted]}>
        {point.latitude.toFixed(4)}, {point.longitude.toFixed(4)}
        {data?.time && ' · ' + t('Weather as of') + ' ' + data.time.replace('T', ' ') + ' (' + t('Location time') + ')'}
      </Text>}
      {!point ? <View style={{ paddingVertical: 12 }}>
        <Text accessibilityRole="alert" style={[TYPE.body, muted]}>{t(!canLocate
          ? 'Map the selected farm to see its weather.'
          : locating ? 'Finding your location…' : denied
            ? 'Location access denied. Allow location in settings or select a mapped farm.'
            : 'Current location is unavailable. Please retry.')}</Text>
        {!canLocate && <Pressable accessibilityRole="button" onPress={mapFarm} style={s.locate}>
          <Text style={[TYPE.label, primary]}>{t('My Farms')}</Text>
        </Pressable>}
      </View> :
        weather.loading ? <PlantLoader size={40} style={s.loading} color={colors.primary} /> :
        !data ? <StatusPanel message={t('Weather update failed')} onRetry={weather.retry} /> :
        <>
          <View style={s.row}>
            <View style={s.reading}>
              <Icon name={icon} color={tone(icon)} size={27} />
              <Text style={[s.temperature, ink]}>{current ? number(data.temperature, '°C') :
                number(day.high, '°') + ' / ' + number(day.low, '°')}</Text>
            </View>
            <Text style={[TYPE.label, muted, s.shrink]}>{t(label)}</Text>
          </View>
          <View style={s.row}>
            <Text style={[TYPE.caption, muted]}>{t('Rain Chance')}  <Text style={ink}>{number(day.rain, '%')}</Text></Text>
            <Text style={[TYPE.caption, muted]}>{current ? t('Humidity') : t('Forecast')}  <Text style={ink}>
              {current ? number(data.humidity, '%') : new Date(day.date + 'T12:00:00').toLocaleDateString(locale, { day: 'numeric', month: 'short' })}
            </Text></Text>
          </View>
          <View style={s.days}>
            {data.days.map((d, i) => {
              const [symbol, description] = weatherCondition(d.code)
              const active = d === day
              const title = !i ? t('Today') : new Date(d.date + 'T12:00:00').toLocaleDateString(locale, { weekday: 'short' })
              return (
                <Pressable key={d.date} accessibilityRole="button" accessibilityState={{ selected: active }}
                  accessibilityLabel={[title, t(description), number(d.high, '°'), number(d.low, '°')].join(', ')}
                  onPress={() => select(d.date)}
                  style={({ hovered, pressed }) => [s.day, (active || hovered || pressed) && { backgroundColor: colors.surface }]}>
                  <Text style={[TYPE.caption, active ? primary : muted, s.middle]}>{title}</Text>
                  <Icon name={symbol} size={20} color={tone(symbol)} />
                  <Text style={[TYPE.label, ink]}>{number(d.high, '°')}</Text>
                </Pressable>
              )
            })}
          </View>
        </>}
      {canLocate && <Pressable disabled={locating} accessibilityRole="button" onPress={locate} style={s.locate}>
        {locating ? <PlantLoader color={colors.primary} /> : <Text style={[TYPE.label, primary]}>{t('Use my location')}</Text>}
      </Pressable>}
      {blocked && Platform.OS !== 'web' && <Pressable accessibilityRole="button" onPress={() => Linking.openSettings().catch(locate)}>
        <Text style={[TYPE.label, primary]}>{t('Open settings')}</Text>
      </Pressable>}
    </View>
  )
}

const s = StyleSheet.create({
  card: { flexGrow: 1, padding: 18, borderRadius: 20, borderWidth: 1, gap: 10, justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  location: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  reading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  temperature: { fontWeight: '700', fontSize: 27 },
  loading: { minHeight: 144 },
  days: { flexDirection: 'row', gap: 3 },
  day: { flex: 1, gap: 4, paddingVertical: 7, alignItems: 'center', borderRadius: 12 },
  middle: { textAlign: 'center' },
  shrink: { flexShrink: 1 },
  locate: { minHeight: 40, alignItems: 'center', justifyContent: 'center', marginVertical: -7 },
})
