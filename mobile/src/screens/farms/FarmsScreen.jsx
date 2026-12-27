import PlantLoader from '../../components/PlantLoader'
import { cropLabel } from '../../constants/crops'
import React, { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import FieldMonitor from './FieldMonitor'
import Button from '../../components/Button'
import Card from '../../components/Card'
import Input from '../../components/Input'
import { useLanguage } from '../../context/LanguageContext'
import { useTheme } from '../../context/ThemeContext'
import { useAuth } from '../../context/AuthContext'
import { activateFarm, farms, getMe, fetchPage } from '../../services/api'

const initial = { name: '', crop_type: '', area_acres: '' }

export default function FarmsScreen({ navigation, route }) {
  const { t, locale } = useLanguage()
  const { colors } = useTheme()
  const { farmer, updateFarmer } = useAuth()
  const [selecting, setSelecting] = useState(null)
  const [selectionError, setSelectionError] = useState(false)
  const [fields, setFields] = useState(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [draft, setDraft] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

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
    setSelecting(id)
    setSelectionError(false)
    try {
      updateFarmer(await activateFarm(id))
    } catch {
      setSelectionError(true)
    } finally {
      setSelecting(null)
    }
  }

  async function syncField(updated) {
    setFields(list => list.map(item => item.id === updated.id ? updated : item))
    if (updated.id === farmer.active_farm_id) {
      try {
        const profile = await getMe()
        if (!profile?.id) throw Error()
        updateFarmer(profile)
      } catch {
        setSelectionError(true)
      }
    }
  }

  async function save() {
    if (saving) return
    const name = draft.name.trim()
    const crop = cropLabel(draft.crop_type)
    const area = Number(draft.area_acres.trim().replace(/[०-९]/g, digit => String(digit.charCodeAt(0) - 0x966)).replace(',', '.'))
    if (name.length < 2 || name.length > 80 || crop.length < 2 || crop.length > 80 || !Number.isFinite(area) || area <= 0) {
      setError('Enter a name, crop and positive area.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const farm = await farms({ name, crop_type: crop, area_acres: area })
      setFields(previous => [...previous, farm].sort((a, b) => a.name.localeCompare(b.name, locale)))
      setDraft(initial)
      if (!farmer.active_farm_id && !fields.length && !farmer.farm) await selectField(farm.id)
    } catch (failure) {
      setError(failure.status === 409 ? 'A farm with this name already exists.' : 'Failed to save farm.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Button title={t('Go back')} variant="outline" onPress={() => navigation.goBack()} style={styles.back} />
        <Text accessibilityRole="header" style={[styles.heading, { color: colors.textPrimary }]}>{t('My Farms')}</Text>
        {loadFailed && !fields ? <Button title={t('Retry')} onPress={() => load()} /> : fields === null ? (
          <PlantLoader color={colors.primary} />
        ) : (
          <>
            {fields.length === 0 && <Text style={{ color: colors.textMuted }}>{t('No registered fields yet.')}</Text>}
            {!!fields.length && <Text style={{ color: colors.textSecondary }}>{t('Choose a field for your dashboard, weather and daily checks.')}</Text>}
            {selectionError && <Text accessibilityRole="alert" style={{ color: colors.error }}>{t('Request failed. Try again.')}</Text>}
            {fields.map(farm => (
              <Card key={farm.id}>
                <Text style={[styles.subtitle, { color: colors.textPrimary }]}>{farm.name}</Text>
                <Text style={{ color: colors.textSecondary }}>{t(cropLabel(farm.crop_type))} · {farm.area_acres.toLocaleString(locale)} {t(farm.area_acres === 1 ? 'acre' : 'acres')}</Text>
                {farmer.active_farm_id === farm.id ? (
                  <Text accessibilityLiveRegion="polite" style={{ color: colors.primary, marginTop: 12, fontWeight: '700' }}>
                    {t('Active farm')}
                  </Text>
                ) : (
                  <Button title={t('Use this farm')} style={{ marginTop: 12 }}
                    loading={selecting === farm.id} disabled={!!selecting || saving} onPress={() => selectField(farm.id)} />
                )}
                <FieldMonitor initialEdit={route.params?.focusId === farm.id && !farm.boundary} farm={farm} onChange={syncField} />
              </Card>
            ))}
            {next && <Button title={t(loadFailed ? 'Retry' : 'Load more')} loading={loading}
              variant="outline" onPress={() => load(true)} />}
            <Card>
              <Text style={[styles.subtitle, { color: colors.textPrimary }]}>{t('Register a field')}</Text>
              <Input label={t('Farm name')} value={draft.name} onChangeText={name => setDraft(current => ({ ...current, name }))} />
              <Input label={t('Crop Type')} value={draft.crop_type} onChangeText={crop_type => setDraft(current => ({ ...current, crop_type }))} />
              <Input label={t('Farm Area (acres)')} value={draft.area_acres} keyboardType="decimal-pad"
                onChangeText={area_acres => setDraft(current => ({ ...current, area_acres }))} />
              {!!error && <Text accessibilityRole="alert" style={{ color: colors.error, marginBottom: 12 }}>{t(error)}</Text>}
              <Button title={t('Register a field')} loading={saving} onPress={save} />
            </Card>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  content: { alignSelf: 'center', width: '100%', maxWidth: 680, padding: 20, gap: 14 },
  back: { alignSelf: 'flex-start' },
  heading: { fontSize: 28, fontWeight: '700' },
  subtitle: { fontSize: 18, fontWeight: '700', marginBottom: 8 },
})
