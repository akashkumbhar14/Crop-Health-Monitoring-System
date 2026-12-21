import React, { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import Svg, { Circle } from 'react-native-svg'
import { useLanguage } from '../../context/LanguageContext'
import { useTheme } from '../../context/ThemeContext'
import { TYPE } from '../../constants/theme'
import Icon from '../../components/Icon'

export default function FieldChecks({ owner, date, alerts }) {
  const { t, locale } = useLanguage()
  const { colors } = useTheme()
  const [done, setDone] = useState(null)
  const [failed, setFailed] = useState(false)
  const key = 'daily_checks:' + owner
  const checks = [
    alerts.find(a => a.id !== 'humidity')?.description || 'Check soil moisture.',
    alerts.find(a => a.id === 'humidity')?.description || 'Look for spots or yellowing on leaves.',
    'Check your field for weeds.',
  ]
  const count = checks.filter(item => done?.includes(item)).length

  useEffect(() => {
    let active = true
    if (!owner) {
      setDone([])
      return
    }
    AsyncStorage.getItem(key).then(raw => {
      const entry = JSON.parse(raw || 'null')
      if (active) setDone(entry?.date === date && Array.isArray(entry.items) ? entry.items : [])
    }).catch(() => {
      if (active) { setDone([]); setFailed(true) }
    })
    return () => { active = false }
  }, [date, key, owner])

  function toggle(item) {
    const items = done.includes(item) ? done.filter(value => value !== item) : [...done, item]
    setDone(items)
    if (owner) AsyncStorage.setItem(key, JSON.stringify({ date, items })).catch(() => setFailed(true))
  }

  return (
    <View style={[s.panel, { backgroundColor: colors.backgroundCard, borderColor: colors.borderLight }]}>
      <View style={s.heading}>
        <View style={s.grow}>
          <Text style={[TYPE.heading, { color: colors.textPrimary }]}>{t('Today’s field checks')}</Text>
          <Text style={[TYPE.caption, { color: colors.textMuted }]}>{t('Tick each check as you finish.')}</Text>
        </View>
        <View style={s.ring}>
          <Svg width={54} height={54} viewBox="0 0 54 54">
            <Circle cx={27} cy={27} r={23} fill="none" strokeWidth={5} stroke={colors.surface} />
            {count > 0 && <Circle cx={27} cy={27} r={23} fill="none" strokeWidth={5} stroke={colors.primary}
              strokeLinecap="round" strokeDasharray={[46 * Math.PI * count / checks.length, 46 * Math.PI]}
              transform="rotate(-90 27 27)" />}
          </Svg>
          <Text style={[TYPE.label, s.score, { color: colors.primary }]}>{count.toLocaleString(locale)}/{checks.length.toLocaleString(locale)}</Text>
        </View>
      </View>
      {checks.map(item => {
        const checked = !!done?.includes(item)
        return (
          <Pressable key={item} accessibilityRole="checkbox" accessibilityState={{ checked }}
            disabled={!done} onPress={() => toggle(item)} style={[s.check, { borderColor: colors.borderLight }]}>
            <View style={[s.box, { borderColor: checked ? colors.primary : colors.textMuted,
              backgroundColor: checked ? colors.primary : 'transparent' }]}>
              {checked && <Icon name="check" color={colors.backgroundCard} size={16} />}
            </View>
            <Text style={[TYPE.body, s.grow, { color: checked ? colors.textMuted : colors.textPrimary,
              textDecorationLine: checked ? 'line-through' : 'none' }]}>{t(item)}</Text>
          </Pressable>
        )
      })}
      {failed && <Text style={{ color: colors.error }}>{t('Progress could not be saved.')}</Text>}
    </View>
  )
}

const s = StyleSheet.create({
  panel: { flexGrow: 1, padding: 20, paddingBottom: 12, borderWidth: 1, borderRadius: 20 },
  heading: { flexDirection: 'row', gap: 10, alignItems: 'center', marginBottom: 12 },
  grow: { flex: 1 },
  ring: { alignItems: 'center', justifyContent: 'center' },
  score: { position: 'absolute' },
  check: { flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 49, paddingVertical: 10, borderTopWidth: 1 },
  box: { width: 21, height: 21, borderWidth: 1.5, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
})
