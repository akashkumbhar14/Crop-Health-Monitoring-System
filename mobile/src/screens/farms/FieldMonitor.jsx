import React, { useState } from 'react'
import { Image, Linking, Modal, ScrollView, useWindowDimensions, Platform, Pressable, Switch, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { hasDecline, recentReadings } from './alerts'
import { acres, closestPin, appendCorner, fieldZoom, moveCenter, midpoint, parseCorners } from './corners'
import * as Location from 'expo-location'
import Svg, { Circle, Line, Polygon, Polyline, Text as SvgText } from 'react-native-svg'
import Button from '../../components/Button'
import Input from '../../components/Input'
import { useLanguage } from '../../context/LanguageContext'
import { useTheme } from '../../context/ThemeContext'
import { getImagery, updateField } from '../../services/api'

const row = { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }
const rad = Math.PI / 180

// Web Mercator world pixels. Store vertices in GeoJSON longitude, latitude order.
function project([lon, lat], size) {
  return [(lon + 180) / 360 * size, (1 - Math.asinh(Math.tan(lat * rad)) / Math.PI) * size / 2]
}

function FieldMap({ center, points, zoom, setCenter, setZoom, height, setPoints, remember, overlay, busy, addPin }) {
  const drag = React.useRef(null)
  const view = React.useRef()
  const start = (x, y, localX, localY) => {
    if (view.current.busy) return
    const pin = closestPin(view.current.pixels, localX, localY)
    drag.current = { ...view.current, pin, x, y, moved: false }
  }
  const move = (x, y) => {
    const d = drag.current
    if (!d) return
    const dx = x - d.x
    const dy = y - d.y
    if (!d.moved && Math.hypot(dx, dy) < 4) return
    if (!d.moved && d.pin >= 0) remember(d.points)
    d.moved = true
    if (d.pin >= 0) {
      const next = moveCenter(d.points[d.pin], d.zoom, -dx, -dy)
      setPoints(d.points.map((p, i) => i === d.pin ? next : p))
    } else setCenter(moveCenter(d.center, d.zoom, dx, dy))
  }
  const finish = (x, y, w) => {
    const d = drag.current
    if (d && !d.moved && d.pin < 0) {
      const point = moveCenter(d.center, d.zoom, w / 2 - x, d.height / 2 - y)
      if (d.zoom >= 15) d.addPin(point)
      else {
        setCenter(point)
        setZoom(Math.min(15, d.zoom + 2))
      }
    }
    drag.current = null
  }
  const map = React.useRef(null)
  const [width, setWidth] = useState(0)
  React.useEffect(() => {
    if (Platform.OS !== 'web') return
    const node = map.current
    const handlers = {
      pointerdown(e) {
        if (!e.isPrimary || e.button !== 0) return
        node.setPointerCapture(e.pointerId)
        const rect = node.getBoundingClientRect()
        start(e.clientX, e.clientY, e.clientX - rect.left, e.clientY - rect.top)
      },
      pointermove(e) {
        if (e.isPrimary) move(e.clientX, e.clientY)
      },
      pointerup(e) {
        if (!e.isPrimary) return
        const rect = node.getBoundingClientRect()
        finish(e.clientX - rect.left, e.clientY - rect.top, rect.width)
      },
      pointercancel() { drag.current = null },
      wheel(e) {
        e.preventDefault()
        if (!e.deltaY || drag.current) return
        setZoom(z => Math.max(2, Math.min(19, z - Math.sign(e.deltaY))))
      },
    }
    for (const [name, fn] of Object.entries(handlers)) node.addEventListener(name, fn, { passive: false })
    return () => {
      for (const [name, fn] of Object.entries(handlers)) node.removeEventListener(name, fn)
    }
  }, [setCenter, setZoom])
  const size = 256 * 2 ** zoom
  const [x, y] = project(center, size)
  const left = x - width / 2
  const top = y - height / 2
  const tiles = []
  for (let i = Math.floor(left / 256); i * 256 < left + width; i++) {
    for (let j = Math.floor(top / 256); j * 256 < top + height; j++) {
      if (i < 0 || j < 0 || i >= 2 ** zoom || j >= 2 ** zoom) continue
      const uri = 'https://tile.openstreetmap.org/' + zoom + '/' + i + '/' + j + '.png'
      tiles.push(<Image draggable={false} key={uri} source={{ uri, headers: { 'User-Agent': 'AgroAssist/1.0 (github.com/akashkumbhar14/Crop-Health-Monitoring-System)' } }}
        style={{ position: 'absolute', left: i * 256 - left, top: j * 256 - top, width: 256, height: 256 }} />)
    }
  }
  const pixels = points.map(p => {
    const [a, b] = project(p, size)
    return [a - left, b - top]
  })
  view.current = { center, zoom, height, points, pixels, busy, addPin }
  const [ox, oy] = overlay ? project(overlay.center, size) : [0, 0]
  const side = overlay ? overlay.span * size / 40075016.686 : 0
  return <>
    <View ref={map} onLayout={e => setWidth(e.nativeEvent.layout.width)}
      style={{ height, overflow: 'hidden', borderRadius: 12, backgroundColor: '#dce6db',
        ...(Platform.OS === 'web' && { touchAction: 'none', cursor: 'grab', userSelect: 'none' }) }}
      {...(Platform.OS !== 'web' && {
        onStartShouldSetResponder: () => true,
        onResponderTerminationRequest: () => false,
        onResponderGrant: ({ nativeEvent: e }) => start(e.pageX, e.pageY, e.locationX, e.locationY),
        onResponderMove: ({ nativeEvent: e }) => move(e.pageX, e.pageY),
        onResponderRelease: ({ nativeEvent: e }) => finish(e.locationX, e.locationY, width),
        onResponderTerminate: () => { drag.current = null },
      })}>
      <View pointerEvents="none" style={{ flex: 1 }}>
        {width > 0 && tiles}
        {overlay && <Image source={{ uri: overlay.uri }} resizeMode="stretch" style={{
          position: 'absolute', left: ox - left - side / 2, top: oy - top - side / 2, width: side, height: side,
        }} />}
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, height, zIndex: 5 }}>
        <Svg width={width || 1} height={height}>
          {pixels.length >= 3 && <Polygon points={pixels.map(p => p.join(',')).join(' ')}
            fill={overlay ? '#ffcc0018' : '#00845444'} stroke={overlay ? '#ffdf50' : '#005834'} strokeWidth={3} />}
          {pixels.length === 2 && <Polyline points={pixels.map(p => p.join(',')).join(' ')}
            stroke="#005834" strokeWidth={3} />}
          {pixels.map(([cx, cy], i) => <Circle key={i} cx={cx} cy={cy} r={13}
            fill={i === 0 ? '#8e1743' : '#1146bd'} stroke="white" strokeWidth={3} />)}
          {pixels.map(([cx, cy], i) => <SvgText key={'n' + i} x={cx} y={cy + 4}
            fontSize={11} fontWeight="bold" textAnchor="middle" fill="white">{String(i + 1)}</SvgText>)}
          {closestPin(pixels, width / 2, height / 2) < 0 && [5, 2].map(weight => {
            const stroke = weight === 5 ? 'white' : '#bd2515'
            return <React.Fragment key={weight}>
              <Line x1={width / 2 - 16} x2={width / 2 + 16} y1={height / 2} y2={height / 2}
                stroke={stroke} strokeWidth={weight} />
              <Line x1={width / 2} x2={width / 2} y1={height / 2 - 16} y2={height / 2 + 16}
                stroke={stroke} strokeWidth={weight} />
            </React.Fragment>
          })}
        </Svg>
        </View>
      </View>
    </View>
    <Text accessibilityRole="link" onPress={() => Linking.openURL('https://www.openstreetmap.org/copyright')}
      style={{ color: '#589878' }}>© OpenStreetMap contributors</Text>
  </>
}

function Trend({ readings }) {
  const { colors } = useTheme()
  const { t, locale } = useLanguage()
  const data = readings.slice(0, 12).reverse()
  const start = Date.parse(data[0].date)
  const end = Date.parse(data[data.length - 1].date)
  const points = data.map(item => [
    10 + 280 * (Date.parse(item.date) - start) / Math.max(1, end - start),
    10 + (1 - item.ndvi) * 50,
  ])
  const label = ms => new Date(ms).toLocaleDateString(locale, { timeZone: 'UTC', day: 'numeric', month: 'short' })
  return <View style={{ backgroundColor: colors.surface, padding: 12, borderRadius: 14 }}>
    <Text style={{ color: colors.textPrimary, fontWeight: '700' }}>{t('NDVI history')}</Text>
    <Svg height={120} width="100%" viewBox="0 0 300 120">
      {[10,60,110].map(y => <Line key={y} x1={10} x2={290} y1={y} y2={y} stroke={colors.border} />)}
      <Polyline points={points.map(p => p.join(',')).join(' ')} fill="none" stroke={colors.primary} strokeWidth={3} />
      {points.map(([cx,cy], i) => <Circle key={i} cx={cx} cy={cy} r={4} fill={colors.primary} />)}
    </Svg>
    <Text style={{ color: colors.textSecondary }}>{label(start)} → {label(end)} · NDVI −1 … +1</Text>
  </View>
}

export default function FieldMonitor({ farm, onChange, initialEdit = false }) {
  const { t, locale, notify } = useLanguage()
  const { colors } = useTheme()
  const { width, height: windowHeight } = useWindowDimensions()
  const desktop = width >= 900 || (width > 600 && windowHeight < 540)
  const height = Math.max(130, windowHeight - (desktop ? 185 : 405))
  const [overlay, setOverlay] = useState(null)
  const [editing, setEditing] = useState(initialEdit)
  const [points, setPoints] = useState(farm.boundary || [])
  const [center, setCenter] = useState(() => midpoint(farm.boundary) || [78.96, 22.59])
  const [corners, setCorners] = useState('')
  const [location, setLocation] = useState('')
  const [zoom, setZoom] = useState(5)
  const [searchError, setSearchError] = useState('')
  const [places, setPlaces] = useState([])
  const [paste, setPaste] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [alerts, setAlerts] = useState(farm.alerts)
  const readings = farm.readings || []
  const recent = recentReadings(readings)
  const changed = JSON.stringify(points) !== JSON.stringify(farm.boundary)
  const alertMessage = (previous, current) =>
    farm.name + ' · NDVI ' + previous + ' → ' + current + '\n' + t('Vegetation declined. Inspect the field.')
  const text = { color: colors.textSecondary, lineHeight: 21 }

  async function locate(gps) {
    if (busy) return
    setBusy(true)
    setError('')
    setSearchError('')
    const [name, region] = location.trim().split(',').map(part => part.trim())
    const numeric = location.includes(',') && Number.isFinite(Number(name))
    try {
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
      let pair = location.split(',').map(n => n.trim() ? Number(n) : NaN)
      if (gps) {
        if (!(await Location.requestForegroundPermissionsAsync()).granted) throw Error()
        const { coords } = await Location.getCurrentPositionAsync({})
        pair = [coords.latitude, coords.longitude]
      }
      if (pair.length !== 2 || !(Math.abs(pair[0]) <= 80 && Math.abs(pair[1]) <= 179.9)) throw Error()
      setCenter([pair[1], pair[0]])
      setZoom(18)
    } catch {
      setSearchError(gps || !numeric ? 'Request failed. Try again.' : 'Enter latitude, longitude.')
    } finally {
      setBusy(false)
    }
  }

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
    if (busy) return
    setEditing(false)
    setOverlay(null)
    setError('')
  }
  function addPin(point) {
    if (busy || corners.trim()) return
    const next = appendCorner(points, point)
    if (next === points) setError('Move the target to a new corner.')
    else change(next)
  }

  async function imagery(vegetation) {
    setBusy(true)
    setError('')
    try {
      const result = await getImagery(farm.id, center, vegetation)
      setOverlay({ ...result, center, vegetation })
      setZoom(Math.max(15, Math.min(17, zoom)))
    } catch (e) {
      setError(e.status === 503 ? 'Satellite checks are disabled.' : 'Request failed. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function submit(save) {
    setBusy(true)
    setError('')
    try {
      onChange(await updateField(farm.id, save ? { points, alerts, version: farm.version } : null))
      setEditing(false)
      setOverlay(null)
    } catch (e) {
      setError(e.status === 422 ? 'Check the corners and field size.' : e.status === 409
        ? 'Reopen My Farms.' : e.status === 503 ? 'Satellite checks are disabled.' : 'Request failed. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return <View style={{ gap: 10, marginTop: 12 }}>
    {editing ? <Modal visible animationType="slide" onRequestClose={close}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={[row, { padding: 12 }]}>
          <Button title={t('Cancel')} variant="outline" disabled={busy} onPress={close} />
          <Text numberOfLines={1} style={{ flex: 1, color: colors.textPrimary, fontWeight: '700' }}>{farm.name}</Text>
        <Button title={t('Save boundary')} loading={busy} disabled={points.length < 3 || !!corners.trim()} onPress={() => submit(true)} />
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
      <Input label={t('Village, town or latitude, longitude')} placeholder="Kolhapur, Maharashtra" returnKeyType="search"
        onSubmitEditing={() => location.trim().length >= 2 && locate(false)}
        value={location} onChangeText={value => { setLocation(value); setPlaces([]); setSearchError('') }} />
      <View style={row}>
        <Button title={t('Search')} disabled={busy || location.trim().length < 2} onPress={() => locate(false)} />
        <Button title={t('Use GPS')} variant="outline" disabled={busy} onPress={() => locate(true)} />
      </View>
      {!!searchError && <Text accessibilityRole="alert" style={{ color: colors.error }}>{t(searchError)}</Text>}
      {places.map(place => <Pressable key={place.id} accessibilityRole="button"
        style={{ borderWidth: 1, borderColor: colors.border, padding: 12, borderRadius: 12 }}
        onPress={() => {
          setCenter([place.longitude, place.latitude])
          setZoom(13)
          setLocation(place.name)
          setPlaces([])
        }}>
        <Text style={{ color: colors.textPrimary, fontWeight: '700' }}>{place.name}</Text>
        <Text style={text}>{[place.admin2, place.admin1, place.country].filter(Boolean).join(', ')}</Text>
      </Pressable>)}
      {!!places.length && <Text style={text}>Open-Meteo · GeoNames</Text>}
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
    </Modal> : <>
      {farm.boundary && <>
        <Text style={text}>{t('Corners')} · {farm.boundary.length}</Text>
        <Text style={text}>{t('Mapped area')} · {farm.mapped_acres.toLocaleString(locale)} {t('acres')}</Text>
        {farm.alerts && hasDecline(recent) &&
          <Text accessibilityRole="alert" style={{ color: colors.error }}>{alertMessage(recent[1].ndvi, recent[0].ndvi)}</Text>}
        {readings.length >= 2 && <Trend readings={readings} />}
        {readings.length > 0 && <Text style={text}>{t('Date · NDVI · usable area')}</Text>}
        {readings.slice(0, 6).map(item => <Text key={item.date} style={text}>
          {item.date}   ·   {item.ndvi.toLocaleString(locale)}   ·   {item.coverage}%
        </Text>)}
        {farm.checked_at && !recent.length && <Text style={text}>{t('Too few clear pixels in 30 days.')}</Text>}
        {farm.checked_at && <Text style={text}>{t('Last check')} · {new Date(
          /Z|[+-]\d\d:\d\d$/.test(farm.checked_at) ? farm.checked_at : farm.checked_at + 'Z'
        ).toLocaleString(locale)}</Text>}
        <Text style={text}>{t('Send boundary to Copernicus for a satellite check. Results refresh every 12 hours.')}</Text>
        <Button title={t('Check vegetation')} loading={busy} onPress={() => submit(false)} />
      </>}
      <Button title={t('Preview alert')} variant="outline" onPress={() =>
        notify('Sample only', t('Sample only') + '\n' + alertMessage('0.78', '0.58'))} />
      <Button title={t('Map field')} disabled={busy} variant="outline" onPress={() => {
        setHistory([])
        setPoints(farm.boundary || [])
        setCenter(midpoint(farm.boundary) || [78.96, 22.59])
        setLocation('')
        setSearchError('')
        setPlaces([])
        setPaste(false)
        setCorners('')
        setZoom(fieldZoom(farm.boundary || []))
        setAlerts(farm.alerts)
        setEditing(true)
        setError('')
      }} />
    </>}
    {!!error && <Text accessibilityRole="alert" style={{ color: colors.error }}>{t(error)}</Text>}
  </View>
}
