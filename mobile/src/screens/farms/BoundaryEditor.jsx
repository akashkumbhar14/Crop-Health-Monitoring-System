import React, { useState } from 'react'
import { Modal, ScrollView, useWindowDimensions, Pressable, Switch, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { acres, appendCorner, fieldZoom, midpoint, parseCorners } from './corners'
import FieldMap from './FieldMap'
import LocationSearch from './LocationSearch'
import useFieldRequests from './useFieldRequests'
import Button from '../../components/Button'
import { useLanguage } from '../../context/LanguageContext'
import { useTheme } from '../../context/ThemeContext'

const row = { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }

export default function BoundaryEditor({ farm, onChange, onClose }) {
  const { busy, setBusy, error, setError, overlay, setOverlay, imagery: loadImage, submit } = useFieldRequests(farm, onChange)
  const { t, locale } = useLanguage()
  const { colors } = useTheme()
  const { width, height: windowHeight } = useWindowDimensions()
  const desktop = width >= 900 || (width > 600 && windowHeight < 540)
  const height = Math.max(130, windowHeight - (desktop ? 185 : 405))
  const [points, setPoints] = useState(farm.boundary || [])
  const [center, setCenter] = useState(() => midpoint(farm.boundary) || [78.96, 22.59])
  const [corners, setCorners] = useState('')
  const [zoom, setZoom] = useState(() => fieldZoom(points))
  const [paste, setPaste] = useState(false)
  const [alerts, setAlerts] = useState(farm.alerts)
  const changed = JSON.stringify(points) !== JSON.stringify(farm.boundary)
  const text = { color: colors.textSecondary, lineHeight: 21 }

  const [history, setHistory] = useState([])
  const remember = previous => {
    setHistory(stack => [...stack.slice(-63), previous])
    setError('')
  }
  const change = next => {
    if (next === points) return
    remember(points)
    setPoints(next)
  }
  const area = acres(points)
  const format = number => number.toLocaleString(locale, { maximumFractionDigits: 3 })
  const close = () => {
    if (!busy) onClose()
  }
  function addPin(point) {
    if (busy || corners.trim()) return
    const next = appendCorner(points, point)
    if (next === points) setError('Move the target to a new corner.')
    else change(next)
  }

  async function imagery(vegetation) {
    if (await loadImage(center, vegetation)) setZoom(Math.max(15, Math.min(17, zoom)))
  }

  async function save() {
    if (await submit({ points, alerts, version: farm.version })) onClose()
  }

  return <Modal visible animationType="slide" onRequestClose={close}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={[row, { padding: 12 }]}>
          <Button title={t('Cancel')} variant="outline" disabled={busy} onPress={close} />
          <Text numberOfLines={1} style={{ flex: 1, color: colors.textPrimary, fontWeight: '700' }}>{farm.name}</Text>
          <Button title={t('Save boundary')} loading={busy} disabled={points.length < 3 || !!corners.trim()} onPress={() => save()} />
        </View>
        <View style={{ flex: 1, flexDirection: desktop ? 'row' : 'column', gap: 10, paddingHorizontal: 12 }}>
          <View style={desktop ? { flex: 1 } : null}>
            <FieldMap {...{ center, points, zoom, setCenter, setZoom, setPoints, remember, overlay, height, busy, addPin }} />
            <Text style={text}>{t('Corners')} {points.length}/64 · ≈ {format(area)} {t('acres')} · {format(area * 40)} {t('Guntha')} · {format(area * 0.40468564224)} ha</Text>
            {overlay && <Text style={text}>Copernicus Sentinel-2 · {t('Visual guide only')}</Text>}
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" style={desktop ? { width: 340 } : { flex: 1 }}
            contentContainerStyle={{ gap: 10, paddingBottom: 36 }}>
            {!!error && <Text accessibilityRole="alert" style={{ color: colors.error }}>{t(error)}</Text>}
            <View style={row}>
              <Button title="−" disabled={busy || zoom <= 2} onPress={() => setZoom(zoom - 1)} />
              <Button title="+" disabled={busy || zoom >= 19} onPress={() => setZoom(zoom + 1)} />
              <Button title={t('Add corner')} disabled={busy || zoom < 15 || points.length >= 64 || !!corners.trim()}
                onPress={() => addPin(center)} />
            </View>
            <Text style={text}>{t(zoom < 15 ? 'Tap the map to zoom in, then tap each corner.' : 'Tap to drop a pin. Drag pins to adjust or drag the map to move.')}</Text>
            <Text style={text}>{center[1].toFixed(7)}, {center[0].toFixed(7)}</Text>
            <View style={row}>
              <Button title={t('Satellite')} disabled={busy || zoom < 13} variant={overlay && !overlay.vegetation ? 'primary' : 'outline'} onPress={() => imagery(false)} />
              <Button title={t('Vegetation')} disabled={busy || zoom < 13} variant={overlay?.vegetation ? 'primary' : 'outline'} onPress={() => imagery(true)} />
              {overlay && <Button title={t('Street map')} disabled={busy} variant="outline" onPress={() => setOverlay(null)} />}
            </View>
            {overlay?.vegetation && <Text style={text}>{t('Green = higher NDVI · Tan = lower · Gray = masked')}</Text>}
            <Text style={text}>{t('Satellite view sends the map center to Copernicus.')}</Text>
            <View style={row}>
              <Button title={t('Undo')} disabled={busy || !history.length} onPress={() => {
                setPoints(history[history.length - 1])
                setHistory(history.slice(0, -1))
                setError('')
              }} />
              <Button title={t('Clear')} disabled={busy || !points.length} variant="outline" onPress={() => change([])} />
              <Button title={t('Find corners')} disabled={busy || !points.length} variant="outline" onPress={() => {
                setCenter(midpoint(points))
                setZoom(fieldZoom(points))
              }} />
            </View>
            <LocationSearch {...{ busy, setBusy, setCenter, setZoom, setError }} />
            <Pressable onPress={() => { setPaste(!paste); setCorners('') }}>
              <Text style={{ color: colors.primary, paddingVertical: 8 }}>{paste ? '− ' : '+ '}{t('Paste corners, one latitude, longitude pair per line')}</Text>
            </Pressable>
            {paste && <>
            <TextInput multiline value={corners} onChangeText={setCorners} editable={!busy}
              accessibilityLabel={t('Latitude, longitude')} placeholder="17.1000, 74.1000"
              placeholderTextColor={colors.textMuted} autoCorrect={false}
              style={{ color: colors.textPrimary, borderColor: colors.border, borderWidth: 1,
                borderRadius: 12, minHeight: 108, padding: 10, textAlignVertical: 'top' }} />
            <Button title={t('Preview boundary')} disabled={busy || !corners.trim()} onPress={() => {
              try {
                const next = parseCorners(corners)
                change(next)
                setCenter(midpoint(next))
                setZoom(fieldZoom(next))
                setPaste(false)
                setCorners('')
                setError('')
              } catch {
                setError('Check the corners and field size.')
              }
            }} />
            </>}
            <View style={row}><Switch disabled={busy} value={alerts} onValueChange={setAlerts} />
                <Text style={text}>{t('Show NDVI decline alerts')}</Text></View>
              {farm.boundary && changed && <Text style={text}>{t('Saving replaces previous readings.')}</Text>}
              {points.map(([lon, lat], index) => (
                <View key={index} style={{ ...row, justifyContent: 'space-between' }}>
                  <Text style={text}>{index + 1}. {lat.toFixed(7)}, {lon.toFixed(7)}</Text>
                  <Pressable disabled={busy} accessibilityRole="button"
                    accessibilityLabel={t('Remove corner') + ' ' + (index + 1)}
                    style={{ padding: 12 }}
                    onPress={() => change(points.filter((_, i) => i !== index))}>
                    <Text style={{ color: colors.error }}>{t('Remove corner')}</Text>
                  </Pressable>
                </View>
              ))}
          </ScrollView>
        </View>
      </SafeAreaView>
    </Modal>
}
