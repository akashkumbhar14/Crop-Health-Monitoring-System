import { cropLabel } from '../../constants/crops'
import React from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import FieldLandscape from '../../components/FieldLandscape'
import Icon from '../../components/Icon'
import { TYPE } from '../../constants/theme'
import { useTheme } from '../../context/ThemeContext'
import { useLanguage } from '../../context/LanguageContext'
import { useScan } from '../../context/ScanContext'

export function FarmSummary({ farm, edit, wide, choose }) {
  const { t, locale } = useLanguage()
  const crop = cropLabel(farm?.crop_type)
  const title = crop ? crop.charAt(0).toUpperCase() + crop.slice(1) : 'Add your farm'
  const area = farm?.area_acres
  return (
    <View style={s.farm}>
      <FieldLandscape wide={wide} />
      <View style={s.farmContent}>
        <View style={s.row}>
          <Icon name="sprout" color="#C7F5C4" size={19} />
          <Text style={[TYPE.label, s.eyebrow]}>{t(farm?.name ? 'Active farm' : 'My Farm')}</Text>
        </View>
        <Text style={s.crop} numberOfLines={2}>{farm?.name || t('Choose a farm')}</Text>
        {crop && <Text style={s.area}>{t(title)}{area > 0 ? ' · ' + area.toLocaleString(locale) + ' ' + t(area === 1 ? 'acre' : 'acres') : ''}</Text>}
        <Pressable accessibilityRole="button" onPress={choose}
          style={({ pressed }) => [s.edit, pressed && s.pressed]}>
          <Text style={[TYPE.label, s.editText]}>{t(farm?.name ? 'Switch farm' : 'My Farms')}</Text>
          <Icon name="arrow" color="#135C40" size={17} />
        </Pressable>
        {farm?.name && <Pressable accessibilityRole="button" onPress={edit} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text style={[TYPE.label, { color: 'white', textDecorationLine: 'underline' }]}>{t('Farm Details')}</Text>
        </Pressable>}
      </View>
    </View>
  )
}

export function CropCheck({ navigation }) {
  const { latest } = useScan()
  const { t, locale } = useLanguage()
  const { colors } = useTheme()
  const sample = process.env.EXPO_PUBLIC_DEMO === 'true'
  const result = latest?.report.result.disease
  return (
    <View style={[s.panel, { backgroundColor: colors.backgroundCard, borderColor: colors.borderLight }]}>
      <View style={s.row}>
        <View style={[s.icon, { backgroundColor: colors.surface }]}>
          <Icon name="Predict" color={colors.primary} size={26} />
        </View>
        <View style={s.grow}>
          <Text style={[TYPE.heading, { color: colors.textPrimary }]}>{t('Crop health')}</Text>
          <Text style={[TYPE.caption, { color: colors.textMuted }]}>{t('Sugarcane')} · {t('Leaf scan')}</Text>
        </View>
      </View>
      {latest ? (
        <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Result', latest.report)}
          style={[s.row, s.result, { backgroundColor: colors.surface }]}>
          <View style={s.grow}>
            <Text style={[TYPE.caption, { color: colors.textSecondary }]}>
              {t(sample ? 'Sample result' : 'Latest scan')} · {new Date(latest.at).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })}
            </Text>
            <Text style={[TYPE.heading, { color: colors.primary }]}>{t(result.name)}</Text>
          </View>
          <Icon name="arrow" color={colors.primary} />
        </Pressable>
      ) : (
        <View style={s.empty}>
          <Text style={[TYPE.label, { color: colors.textPrimary }]}>{t('No scans this session')}</Text>
          <Text style={[TYPE.body, { color: colors.textMuted }]}>{t(sample ?
            'Try a leaf photo to see a sample report. No model runs in demo mode.' :
            'Take a clear photo of a sugarcane leaf to check for signs of disease.')}</Text>
        </View>
      )}
      <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Predict')}
        style={({ pressed }) => [s.scan, { backgroundColor: colors.primary }, pressed && s.pressed]}>
        <Icon name="Predict" color={colors.backgroundCard} size={19} />
        <Text style={[TYPE.label, { color: colors.backgroundCard }]}>{t(latest ? 'Scan Again' : 'Scan Crop')}</Text>
      </Pressable>
    </View>
  )
}

const s = StyleSheet.create({
  farm: { flexGrow: 1, backgroundColor: '#135C40', overflow: 'hidden', borderRadius: 20, justifyContent: 'center', padding: 22 },
  farmContent: { maxWidth: '70%', alignItems: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  eyebrow: { color: '#DCFFE1' },
  crop: { color: 'white', fontWeight: '700', fontSize: 28, lineHeight: 40, marginTop: 14 },
  area: { fontSize: 17, lineHeight: 25, color: '#E1F7E9' },
  edit: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 22, paddingHorizontal: 14, minHeight: 44, borderRadius: 12, backgroundColor: '#F2FFE9' },
  editText: { color: '#135C40', flexShrink: 1 },
  pressed: { opacity: 0.76 },
  panel: { padding: 19, borderWidth: 1, borderRadius: 20, gap: 15, flexGrow: 1, justifyContent: 'space-between' },
  grow: { flex: 1 },
  icon: { padding: 10, borderRadius: 14 },
  empty: { gap: 4 },
  result: { padding: 12, borderRadius: 12 },
  scan: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: 12, gap: 9 },
})
