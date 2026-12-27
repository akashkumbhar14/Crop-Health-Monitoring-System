import React, { useState } from 'react'
import { Modal, ScrollView, useWindowDimensions, Pressable, Switch, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { appendCorner, fieldZoom, midpoint, parseCorners } from './corners'
import Input from '../../components/Input'
import Icon from '../../components/Icon'
import { cropLabel } from '../../constants/crops'
import { difference, enteredAcres, measuredAcres } from './area'
import LocalMap from './LocalMap'
import { maxZoom } from './mapTiles'
import FieldMap from './FieldMap'
import LocationSearch from './LocationSearch'
import useFieldRequests from './useFieldRequests'
import Button from '../../components/Button'
import { useLanguage } from '../../context/LanguageContext'
import { useTheme } from '../../context/ThemeContext'

const row = { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }

export default function BoundaryEditor({ farm, onChange, onClose }) {
  const { busy, setBusy, error, setError, overlay, setOverlay, imagery: loadImage, submit } = useFieldRequests(farm, onChange)
  const { t, locale, notify } = useLanguage()
  const { colors } = useTheme()
  const { width, height: windowHeight } = useWindowDimensions()
  const desktop = width >= 860 && windowHeight >= 620
  const height = desktop ? windowHeight - 310 : Math.min(380, Math.max(250, windowHeight * 0.42))
  const creating = !farm.id
  const [name, setName] = useState(farm.name)
  const [crop, setCrop] = useState(farm.crop_type)
  const [manual, setManual] = useState(String(farm.entered_acres ?? farm.area_acres ?? ''))
  const [localMode, setLocalMode] = useState(false)
  React.useEffect(() => () => {
    if (overlay?.uri?.startsWith('blob:')) URL.revokeObjectURL(overlay.uri)
  }, [overlay])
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
  const area = measuredAcres(points)
  const entered = enteredAcres(manual)
  const delta = difference(entered, area)
  const heading = { color: colors.textPrimary, fontWeight: '700', fontSize: 17 }
  const panel = { padding: 16, borderRadius: 18, backgroundColor: colors.backgroundCard,
    borderWidth: 1, borderColor: colors.borderLight }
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

  function switchLayer(layer) {
    setError('')
    setOverlay(null)
    setLocalMode(layer === 'local')
    if (layer === 'vegetation' || layer === 'overview') loadImage(center, layer === 'vegetation', zoom >= 17 && layer === 'overview')
  }

  function unavailable() {
    setOverlay(null)
    setError('Image unavailable. Your pins are unchanged.')
  }

  const validDetails = !creating || [name.trim(), cropLabel(crop)].every(value => value.length >= 2 && value.length <= 80)
  const canSave = !!(validDetails && area && entered && !corners.trim())
  const values = [
    [t('Entered area'), entered],
    [t('Mapped area'), area],
  ]
  const measurement = value => value ? format(value) + ' ' + t('acres') : '—'
  const differenceLabel = delta && t('Difference') + ' · ' + delta.percent.toLocaleString(locale, { maximumFractionDigits: 2 }) + '%'

  async function save() {
    if (busy || !canSave) return
    const payload = creating
      ? { name: name.trim(), crop_type: cropLabel(crop), area_acres: entered, boundary: points, alerts }
      : { points, alerts, version: farm.version, entered_acres: entered }
    if (await submit(payload)) onClose()
  }

  function review() {
    if (!delta?.significant || (!creating && !changed && entered === farm.entered_acres)) return save()
    notify('Check farm area', [
      ...values.map(([label, value]) => label + ' · ' + measurement(value)),
      differenceLabel, t('The mapped area will be used. Adjust the pins if the boundary is wrong.'),
    ].join('\n'), [
      { text: 'Edit boundary', style: 'cancel' },
      { text: 'Use mapped area', onPress: save },
    ])
  }

  const map = (
    <View style={{ gap: 6 }}>
      <View style={row}>
        {[
          ['street', 'Street map', !localMode && !overlay],
          ['local', 'My image', localMode],
          ['overview', 'Satellite', overlay && !localMode && !overlay.vegetation],
          ['vegetation', 'Vegetation', overlay?.vegetation],
        ].map(([layer, label, active]) => (
          <Pressable key={layer} accessibilityRole="button" accessibilityState={{ selected: !!active }}
            disabled={busy || (layer !== 'street' && layer !== 'local' && zoom < 13)}
            onPress={() => switchLayer(layer)}
            style={{ paddingHorizontal: 10, paddingVertical: 12, borderRadius: 12,
              backgroundColor: active ? '#155B43' : colors.backgroundCard,
              opacity: busy || (layer !== 'street' && layer !== 'local' && zoom < 13) ? 0.5 : 1 }}>
            <Text style={{ fontWeight: '600', color: active ? '#fff' : colors.textPrimary }}>{t(label)}</Text>
          </Pressable>
        ))}
      </View>
      <FieldMap {...{ center, points, zoom, setCenter, setZoom, setPoints, remember, overlay, height, busy, addPin }}
        onImageError={unavailable} />
      {overlay && !localMode && <Text style={text}>Sentinel-2 · 10 m/px · {t('Overview only. Use coordinates for small fields.')}</Text>}
      {overlay?.vegetation && <Text style={text}>{t('Green = higher NDVI · Tan = lower · Gray = masked')}</Text>}
      <View style={row}>
        <Button title="−" disabled={busy || zoom <= 2} onPress={() => setZoom(zoom - 1)} />
        <Button title="+" disabled={busy || zoom >= maxZoom} onPress={() => setZoom(zoom + 1)} />
        <Button title={t('Add corner')} disabled={busy || zoom < 15 || points.length >= 64 || !!corners.trim()}
          onPress={() => addPin(center)} />
      </View>
      <Text style={text}>{t('Corners')} {points.length}/64 · {area ? measurement(area) : '—'}</Text>
    </View>
  )

  return <Modal visible animationType="slide" onRequestClose={close}>
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={[row, { paddingHorizontal: 16, paddingVertical: 12 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Cancel')} onPress={close} disabled={busy}
          style={{ padding: 10, backgroundColor: colors.backgroundCard, borderRadius: 22 }}>
          <Icon name="close" />
        </Pressable>
        <Text numberOfLines={1} style={[heading, { flex: 1 }]}>{creating ? t('Add Farm') : farm.name}</Text>
        <Button title={t(creating ? 'Save farm' : 'Save boundary')} disabled={!canSave} loading={busy} onPress={review} />
      </View>
      {!!error && <Text accessibilityRole="alert" style={{ color: colors.error, padding: 10 }}>{t(error)}</Text>}
      <View style={{ flex: 1, flexDirection: 'row', gap: 16, paddingHorizontal: 14 }}>
        <ScrollView keyboardShouldPersistTaps="handled" style={desktop ? { width: 378, flexGrow: 0 } : { flex: 1 }}
          contentContainerStyle={{ gap: 12, paddingBottom: 48 }}>
          <View style={panel}>
            {creating && <>
              <Input label={t('Farm name')} value={name} onChangeText={setName} />
              <Input label={t('Crop Type')} value={crop} onChangeText={setCrop} />
              {!validDetails && !!name && !!crop && <Text style={{ color: colors.error }}>{t('Use 2 to 80 characters for each name.')}</Text>}
            </>}
            <Input label={t('Farm Area (acres)')} value={manual} keyboardType="decimal-pad" onChangeText={setManual}
              error={manual && !entered ? t('Enter a positive farm area.') : ''} style={{ marginBottom: 0 }} />
          </View>
          <View style={[panel, { gap: 10 }]}>
            <Text style={heading}>{t('Locate your farm')}</Text>
            <LocationSearch {...{ busy, setBusy, setCenter, setZoom, setError }} />
          </View>
          <Text style={text}>{t(zoom < 15 ? 'Tap the map to zoom in, then tap each corner.' : 'Tap to drop a pin. Drag pins to adjust or drag the map to move.')}</Text>
          <Text style={text}>{t('Satellite view sends the map center to Copernicus.')}</Text>
          {localMode && <LocalMap onApply={image => {
            setOverlay(image)
            setCenter(midpoint(image.bounds))
            setZoom(fieldZoom(image.bounds))
            setError('')
          }} />}
          {!desktop && map}
          <View style={[panel, { gap: 8 }]}>
            {values.map(([label, value]) => <View key={label} style={[row, { justifyContent: 'space-between' }]}>
              <Text style={text}>{label}</Text>
              <Text style={heading}>{measurement(value)}</Text>
            </View>)}
            {delta && <Text style={text}>{differenceLabel}</Text>}
            {area ? <Text style={text}>{format(area * 40)} {t('Guntha')} · {format(area * 0.40468564224)} ha</Text>
              : <Text style={{ color: points.length < 3 ? colors.textSecondary : colors.error }}>
                {t(points.length < 3 ? 'Mark at least three corners.' : 'Check the corners and field size.')}
              </Text>}
            {delta?.significant && <Text accessibilityRole="alert" style={{ color: colors.error }}>
              {t('The mapped area will be used. Adjust the pins if the boundary is wrong.')}
            </Text>}
          </View>
          <Text style={text}>{center[1].toFixed(7)}, {center[0].toFixed(7)}</Text>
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
          <Pressable onPress={() => { setPaste(!paste); setCorners('') }}>
            <Text style={{ color: colors.primary, paddingVertical: 8 }}>{paste ? '− ' : '+ '}{t('Paste corners, one latitude, longitude pair per line')}</Text>
          </Pressable>
          {paste && <>
          <TextInput multiline value={corners} onChangeText={setCorners} editable={!busy}
            accessibilityLabel={t('Latitude, longitude')} placeholder={'17.1000, 74.1000\n16°33′04.3″N 74°12′41.8″E'}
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
        {desktop && <View style={{ flex: 1 }}>{map}</View>}
      </View>
    </SafeAreaView>
  </Modal>
}
