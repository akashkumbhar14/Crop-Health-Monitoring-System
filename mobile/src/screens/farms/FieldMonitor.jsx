import React, { useState } from 'react'
import { Text, View } from 'react-native'
import FieldMap from './FieldMap'
import { fieldZoom, midpoint } from './corners'
import BoundaryEditor from './BoundaryEditor'
import VegetationTrend from './VegetationTrend'
import useFieldRequests from './useFieldRequests'
import { hasDecline, recentReadings } from './alerts'
import Button from '../../components/Button'
import { useLanguage } from '../../context/LanguageContext'
import { useTheme } from '../../context/ThemeContext'

export default function FieldMonitor({ farm, onChange, initialEdit = false }) {
  const { t, locale, notify } = useLanguage()
  const { colors } = useTheme()
  const [editing, setEditing] = useState(initialEdit)
  const { busy, error, setError, submit } = useFieldRequests(farm, onChange)
  const readings = farm.readings || []
  const recent = recentReadings(readings)
  const alertMessage = (previous, current) =>
    farm.name + ' · NDVI ' + previous + ' → ' + current + '\n' + t('Vegetation declined. Inspect the field.')
  const text = { color: colors.textSecondary, lineHeight: 21 }

  if (editing) {
    return <BoundaryEditor farm={farm} onChange={onChange} onClose={() => setEditing(false)} />
  }

  return <View style={{ gap: 10, marginTop: 12 }}>
      {farm.boundary && <>
        <FieldMap readOnly center={midpoint(farm.boundary)} points={farm.boundary}
          zoom={fieldZoom(farm.boundary)} height={254} />
        <Text style={text}>{t('Entered area')} · {(farm.entered_acres ?? farm.area_acres).toLocaleString(locale)} {t('acres')}</Text>
        <Text style={text}>{t('Corners')} · {farm.boundary.length}</Text>
        <Text style={text}>{t('Mapped area')} · {(farm.mapped_acres ?? farm.area_acres).toLocaleString(locale)} {t('acres')}</Text>
        {farm.alerts && hasDecline(recent) &&
          <Text accessibilityRole="alert" style={{ color: colors.error }}>{alertMessage(recent[1].ndvi, recent[0].ndvi)}</Text>}
        {readings.length >= 2 && <VegetationTrend readings={readings} />}
        {readings.length > 0 && <Text style={text}>{t('Date · NDVI · usable area')}</Text>}
        {readings.slice(0, 6).map(item => <Text key={item.date} style={text}>
          {item.date}   ·   {item.ndvi.toLocaleString(locale)}   ·   {item.coverage}%
        </Text>)}
        {farm.checked_at && !recent.length && <Text style={text}>{t('Too few clear pixels in 30 days.')}</Text>}
        {farm.checked_at && <Text style={text}>{t('Last check')} · {new Date(
          /Z|[+-]\d\d:\d\d$/.test(farm.checked_at) ? farm.checked_at : farm.checked_at + 'Z'
        ).toLocaleString(locale)}</Text>}
        <Text style={text}>{t('Send boundary to Copernicus for a satellite check. Results refresh every 12 hours.')}</Text>
        <Button title={t('Check vegetation')} loading={busy} onPress={() => submit()} />
      </>}
      <Button title={t('Preview alert')} variant="outline" onPress={() =>
        notify('Sample only', t('Sample only') + '\n' + alertMessage('0.78', '0.58'))} />
      <Button title={t(farm.boundary ? 'Edit boundary' : 'Map field')} disabled={busy} variant="outline" onPress={() => {
        setError('')
        setEditing(true)
      }} />
    {!!error && <Text accessibilityRole="alert" style={{ color: colors.error }}>{t(error)}</Text>}
  </View>
}
