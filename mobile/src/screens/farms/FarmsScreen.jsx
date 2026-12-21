import React, { useEffect, useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, Text } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import FieldMonitor from './FieldMonitor'
import Button from '../../components/Button'
import Card from '../../components/Card'
import Input from '../../components/Input'
import { useLanguage } from '../../context/LanguageContext'
import { useTheme } from '../../context/ThemeContext'
import { farms } from '../../services/api'

const initial = { name: '', crop_type: '', area_acres: '' }

export default function FarmsScreen({ navigation }) {
  const { t, locale } = useLanguage()
  const { colors } = useTheme()
  const [fields, setFields] = useState(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [draft, setDraft] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function load() {
    setLoadFailed(false)
    try {
      setFields(await farms())
    } catch {
      setLoadFailed(true)
    }
  }

  useEffect(() => { load() }, [])

  async function save() {
    if (saving) return
    const name = draft.name.trim()
    const crop = draft.crop_type.trim()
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
        {loadFailed ? <Button title={t('Retry')} onPress={load} /> : fields === null ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <>
            {fields.length === 0 && <Text style={{ color: colors.textMuted }}>{t('No registered fields yet.')}</Text>}
            {fields.map(farm => (
              <Card key={farm.id}>
                <Text style={[styles.subtitle, { color: colors.textPrimary }]}>{farm.name}</Text>
                <Text style={{ color: colors.textSecondary }}>{t(farm.crop_type)} · {farm.area_acres.toLocaleString(locale)} {t('acres')}</Text>
                <FieldMonitor farm={farm} onChange={updated =>
                  setFields(list => list.map(item => item.id === updated.id ? updated : item))} />
              </Card>
            ))}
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
