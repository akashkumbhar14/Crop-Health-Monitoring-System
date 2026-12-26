import React from 'react'
import { Text, View } from 'react-native'
import Svg, { Circle, Line, Polyline } from 'react-native-svg'
import { useLanguage } from '../../context/LanguageContext'
import { useTheme } from '../../context/ThemeContext'

export default function VegetationTrend({ readings }) {
  const { colors } = useTheme()
  const { t, locale } = useLanguage()
  const data = readings.slice(0, 12).reverse()
  const start = Date.parse(data[0].date)
  const end = Date.parse(data[data.length - 1].date)
  const points = data.map(item => [
    10 + 280 * (Date.parse(item.date) - start) / Math.max(1, end - start),
    10 + (1 - item.ndvi) * 50,
  ])
  const label = ms => new Date(ms).toLocaleDateString(locale, { timeZone: 'UTC', day: 'numeric', month: 'short' })
  return <View style={{ backgroundColor: colors.surface, padding: 12, borderRadius: 14 }}>
    <Text style={{ color: colors.textPrimary, fontWeight: '700' }}>{t('NDVI history')}</Text>
    <Svg height={120} width="100%" viewBox="0 0 300 120">
      {[10,60,110].map(y => <Line key={y} x1={10} x2={290} y1={y} y2={y} stroke={colors.border} />)}
      <Polyline points={points.map(p => p.join(',')).join(' ')} fill="none" stroke={colors.primary} strokeWidth={3} />
      {points.map(([cx,cy], i) => <Circle key={i} cx={cx} cy={cy} r={4} fill={colors.primary} />)}
    </Svg>
    <Text style={{ color: colors.textSecondary }}>{label(start)} → {label(end)} · NDVI −1 … +1</Text>
  </View>
}
