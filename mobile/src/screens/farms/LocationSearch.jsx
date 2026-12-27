import React, { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { parsePoint } from './corners'
import * as Location from 'expo-location'
import Button from '../../components/Button'
import Input from '../../components/Input'
import { useLanguage } from '../../context/LanguageContext'
import { useTheme } from '../../context/ThemeContext'

const row = { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }

export default function LocationSearch({ busy, setBusy, setCenter, setZoom, setError }) {
  const { t, locale } = useLanguage()
  const { colors } = useTheme()
  const text = { color: colors.textSecondary, lineHeight: 21 }
  const [location, setLocation] = useState('')
  const [searchError, setSearchError] = useState('')
  const [accuracy, setAccuracy] = useState(null)
  const [places, setPlaces] = useState([])

  async function locate(gps) {
    if (busy) return
    setBusy(true)
    setError('')
    setSearchError('')
    const [name, region] = location.trim().split(',').map(part => part.trim())
    const numeric = location.includes('°') || (location.includes(',') && Number.isFinite(Number(name)))
    try {
      setAccuracy(null)
      setPlaces([])
      if (!gps && !numeric) {
        const url = 'https://geocoding-api.open-meteo.com/v1/search?count=25&language=' +
          locale.slice(0, 2) + '&name=' + encodeURIComponent(name)
        const response = await fetch(url)
        if (!response.ok) throw Error()
        const data = await response.json()
        const matches = (data.results || []).filter(p => Math.abs(p.latitude) <= 80)
        const ranked = region ? matches.filter(p =>
          [p.admin1, p.admin2, p.country].join(' ').toLowerCase().includes(region.toLowerCase())) : []
        setPlaces((ranked.length ? ranked : matches).slice(0, 6))
        if (!matches.length) setSearchError('No matches. Try a nearby town or coordinates.')
        return
      }
      let point
      if (gps) {
        if (!(await Location.requestForegroundPermissionsAsync()).granted) throw Error()
        const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest })
        point = parsePoint(coords.latitude + ',' + coords.longitude)
        if (Number.isFinite(coords.accuracy)) setAccuracy(Math.ceil(coords.accuracy))
      } else point = parsePoint(location)
      setCenter(point)
      setZoom(19)
    } catch {
      setSearchError(gps || !numeric ? 'Request failed. Try again.' : 'Enter latitude, longitude.')
    } finally {
      setBusy(false)
    }
  }

  return <>
      <Input label={t('Village, town or latitude, longitude')} placeholder="Kolhapur, Maharashtra" returnKeyType="search"
        onSubmitEditing={() => location.trim().length >= 2 && locate(false)}
        editable={!busy} value={location} onChangeText={value => { setLocation(value); setPlaces([]); setSearchError('') }} />
      <View style={row}>
        <Button title={t('Search')} disabled={busy || location.trim().length < 2} onPress={() => locate(false)} />
        <Button title={t('Use GPS')} variant="outline" disabled={busy} onPress={() => locate(true)} />
      </View>
      {accuracy !== null && <Text style={text}>{t('GPS accuracy')} ±{accuracy} m · {t('Check the target before adding a corner.')}</Text>}
      {!!searchError && <Text accessibilityRole="alert" style={{ color: colors.error }}>{t(searchError)}</Text>}
      {places.map(place => <Pressable key={place.id} accessibilityRole="button"
        style={{ borderWidth: 1, borderColor: colors.border, padding: 12, borderRadius: 12 }}
        onPress={() => {
          setCenter([place.longitude, place.latitude])
          setZoom(13)
          setLocation(place.name)
          setAccuracy(null)
      setPlaces([])
        }}>
        <Text style={{ color: colors.textPrimary, fontWeight: '700' }}>{place.name}</Text>
        <Text style={text}>{[place.admin2, place.admin1, place.country].filter(Boolean).join(', ')}</Text>
      </Pressable>)}
      {!!places.length && <Text style={text}>Open-Meteo · GeoNames</Text>}
  </>
}
