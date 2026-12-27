import React, { useState } from 'react'
import { Text, View } from 'react-native'
import { launchImageLibrary } from '../../services/imagePicker'
import { useLanguage } from '../../context/LanguageContext'
import { useTheme } from '../../context/ThemeContext'
import Button from '../../components/Button'
import Input from '../../components/Input'
import { parsePoint } from './corners'

export default function LocalMap({ onApply }) {
  const { t } = useLanguage()
  const { colors } = useTheme()
  const [northWest, setNorthWest] = useState('')
  const [southEast, setSouthEast] = useState('')
  const [error, setError] = useState('')

  function choose() {
    let bounds
    try {
      bounds = [parsePoint(northWest), parsePoint(southEast)]
      const [[west, north], [east, south]] = bounds
      if (west >= east || south >= north || east - west > 0.1 || north - south > 0.1) throw Error()
    } catch {
      setError('Check the image corners. Use a small north-up map.')
      return
    }
    setError('')
    launchImageLibrary({ mediaType: 'photo', selectionLimit: 1 }, result => {
      if (result.didCancel) return
      const uri = result.assets?.[0]?.uri
      if (!uri) return setError('Image unavailable. Your pins are unchanged.')
      onApply({ uri, bounds })
    })
  }

  return <View style={{ padding: 14, borderRadius: 14, backgroundColor: colors.backgroundCard }}>
    <Text style={{ color: colors.textSecondary, marginBottom: 12 }}>
      {t('Use a north-up aerial image with known edge coordinates. It stays on this device.')}
    </Text>
    <Input label={t('Top left · latitude, longitude')} value={northWest} onChangeText={setNorthWest} />
    <Input label={t('Bottom right · latitude, longitude')} value={southEast} onChangeText={setSouthEast} />
    {!!error && <Text accessibilityRole="alert" style={{ color: colors.error }}>{t(error)}</Text>}
    <Button title={t('Choose image')} onPress={choose} />
  </View>
}
