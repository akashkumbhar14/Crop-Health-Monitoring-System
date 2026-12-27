import PlantLoader from '../../components/PlantLoader'
import { cropLabel } from '../../constants/crops'
import React, { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View, Pressable } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import FieldMonitor from './FieldMonitor'
import Button from '../../components/Button'
import Card from '../../components/Card'
import BoundaryEditor from './BoundaryEditor'
import Icon from '../../components/Icon'
import { useLanguage } from '../../context/LanguageContext'
import { useTheme } from '../../context/ThemeContext'
import { useAuth } from '../../context/AuthContext'
import { activateFarm, getMe, fetchPage } from '../../services/api'

const initial = { name: '', crop_type: '', alerts: false }

export default function FarmsScreen({ navigation, route }) {
  const { t, locale } = useLanguage()
  const { colors } = useTheme()
  const { farmer, updateFarmer } = useAuth()
  const scroll = React.useRef(null)
  const selectionVersion = React.useRef(0)
  const [selecting, setSelecting] = useState(null)
  const [selectionError, setSelectionError] = useState(false)
  const [fields, setFields] = useState(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [adding, setAdding] = useState(false)
  const [next, setNext] = useState(null)
  const [loading, setLoading] = useState(false)
  const focus = React.useRef(route.params?.focusId || farmer.active_farm_id)

  async function load(more = false) {
    setLoading(true)
    setLoadFailed(false)
    try {
      const page = await fetchPage('farms', more ? next : null, { focus: focus.current })
      setNext(page.next)
      setFields(old => {
        if (!more) return page.items
        const seen = new Set(old.map(field => field.id))
        return old.concat(page.items.filter(field => !seen.has(field.id)))
      })
    } catch {
      setLoadFailed(true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  async function selectField(id) {
    if (selecting) return
    selectionVersion.current += 1
    setSelecting(id)
    setSelectionError(false)
    try {
      const profile = await activateFarm(id)
      updateFarmer(profile)
      scroll.current?.scrollTo({ y: 0, animated: true })
    } catch {
      setSelectionError(true)
    } finally {
      setSelecting(null)
    }
  }

  const version = selectionVersion.current
  async function syncField(updated) {
    setFields(list => list.map(item => item.id === updated.id ? updated : item))
    if (version === selectionVersion.current && updated.id === farmer.active_farm_id) {
      try {
        const profile = await getMe()
        if (!profile?.id) throw Error()
        if (version === selectionVersion.current) updateFarmer(profile)
      } catch {
        setSelectionError(true)
      }
    }
  }

  async function created(farm) {
    setFields(list => [farm, ...list.filter(item => item.id !== farm.id)])
    await selectField(farm.id)
  }

  const ordered = fields && [
    ...fields.filter(f => f.id === farmer.active_farm_id),
    ...fields.filter(f => f.id !== farmer.active_farm_id),
  ]

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Go back')}
            style={[styles.back, { backgroundColor: colors.backgroundCard }]} onPress={() => navigation.goBack()}>
            <Icon name="back" />
          </Pressable>
          <Text accessibilityRole="header" style={[styles.heading, { color: colors.textPrimary }]}>{t('My Farms')}</Text>
          {fields && <Button title={t('Add Farm')} disabled={!!selecting || loading} onPress={() => setAdding(true)} />}
        </View>
        {adding && <BoundaryEditor farm={initial} onChange={created} onClose={() => setAdding(false)} />}
        {loadFailed && !fields ? <Button title={t('Retry')} onPress={() => load()} /> : fields === null ? (
          <PlantLoader color={colors.primary} />
        ) : (
          <>
            {fields.length === 0 && <Text style={{ color: colors.textMuted }}>{t('No registered fields yet.')}</Text>}
            {!!fields.length && <Text style={{ color: colors.textSecondary }}>{t('Choose a field for your dashboard, weather and daily checks.')}</Text>}
            {selectionError && <Text accessibilityRole="alert" style={{ color: colors.error }}>{t('Request failed. Try again.')}</Text>}
            {ordered.map(farm => (
              <Card key={farm.id}>
                <Text style={[styles.subtitle, { color: colors.textPrimary }]}>{farm.name}</Text>
                <Text style={{ color: colors.textSecondary }}>{t(cropLabel(farm.crop_type))} · {farm.area_acres.toLocaleString(locale)} {t(farm.area_acres === 1 ? 'acre' : 'acres')}</Text>
                {farmer.active_farm_id === farm.id ? (
                  <Text accessibilityLiveRegion="polite" style={{ color: colors.primary, marginTop: 12, fontWeight: '700' }}>
                    {t('Active farm')}
                  </Text>
                ) : (
                  <Button title={t('Use this farm')} style={{ marginTop: 12 }}
                    loading={selecting === farm.id} disabled={!!selecting} onPress={() => selectField(farm.id)} />
                )}
                {farmer.active_farm_id === farm.id && <FieldMonitor initialEdit={route.params?.focusId === farm.id && !farm.boundary} farm={farm} onChange={syncField} />}
              </Card>
            ))}
            {next && <Button title={t(loadFailed ? 'Retry' : 'Load more')} loading={loading}
              variant="outline" onPress={() => load(true)} />}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  content: { alignSelf: 'center', width: '100%', maxWidth: 680, padding: 20, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  back: { borderRadius: 22, padding: 11 },
  heading: { flexGrow: 1, fontSize: 23, fontWeight: '700' },
  subtitle: { fontSize: 18, fontWeight: '700', marginBottom: 8 },
})
