import React, { useState } from 'react'
import { Image, Linking, Platform, Text, View } from 'react-native'
import { closestPin, moveCenter } from './corners'
import { distanceScale, maxZoom, overlayFrame, project, tileGrid, tileUrl } from './mapTiles'
import Svg, { Circle, Line, Polygon, Polyline, Text as SvgText } from 'react-native-svg'

export default function FieldMap({ center, points, zoom, setCenter, setZoom, height, setPoints, remember, overlay, busy, addPin, readOnly = false, onImageError }) {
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
    if (readOnly || Platform.OS !== 'web') return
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
        setZoom(z => Math.max(2, Math.min(maxZoom, z - Math.sign(e.deltaY))))
      },
    }
    for (const [name, fn] of Object.entries(handlers)) node.addEventListener(name, fn, { passive: false })
    return () => {
      for (const [name, fn] of Object.entries(handlers)) node.removeEventListener(name, fn)
    }
  }, [readOnly, setCenter, setZoom])
  const size = 256 * 2 ** zoom
  const [x, y] = project(center, size)
  const left = x - width / 2
  const top = y - height / 2
  const scale = distanceScale(center[1], zoom)
  const { level, edge } = tileGrid(zoom)
  const tiles = []
  for (let i = Math.floor(left / edge); width && i * edge < left + width; i++) {
    for (let j = Math.floor(top / edge); j * edge < top + height; j++) {
      if (i < 0 || j < 0 || i >= 2 ** level || j >= 2 ** level) continue
      const uri = tileUrl(level, i, j)
      const source = { uri, headers: { 'User-Agent': 'AgroAssist/1.0 (github.com/akashkumbhar14/Crop-Health-Monitoring-System)' } }
      tiles.push(<Image draggable={false} key={uri} source={source} resizeMode="stretch"
        style={{ position: 'absolute', left: i * edge - left, top: j * edge - top, width: edge, height: edge }} />)
    }
  }
  const pixels = points.map(p => {
    const [a, b] = project(p, size)
    return [a - left, b - top]
  })
  view.current = { center, zoom, height, points, pixels, busy, addPin }
  const frame = overlay && overlayFrame(overlay, size)
  return <>
    <View ref={map} onLayout={e => setWidth(e.nativeEvent.layout.width)}
      style={{ height, overflow: 'hidden', borderRadius: 12, backgroundColor: '#dce6db',
        ...(!readOnly && Platform.OS === 'web' && { touchAction: 'none', cursor: 'grab', userSelect: 'none' }) }}
      {...(!readOnly && Platform.OS !== 'web' && {
        onStartShouldSetResponder: () => true,
        onResponderTerminationRequest: () => false,
        onResponderGrant: ({ nativeEvent: e }) => start(e.pageX, e.pageY, e.locationX, e.locationY),
        onResponderMove: ({ nativeEvent: e }) => move(e.pageX, e.pageY),
        onResponderRelease: ({ nativeEvent: e }) => finish(e.locationX, e.locationY, width),
        onResponderTerminate: () => { drag.current = null },
      })}>
      <View pointerEvents="none" style={{ flex: 1 }}>
        {width > 0 && tiles}
        {overlay && <Image source={{ uri: overlay.uri }} resizeMode="stretch" onError={onImageError}
          style={{ position: 'absolute', ...frame, left: frame.left - left, top: frame.top - top,
            ...(Platform.OS === 'web' && !overlay.bounds && { imageRendering: 'pixelated' }) }} />}
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, height, zIndex: 5 }}>
        <Svg width={width || 1} height={height}>
          {pixels.length >= 3 && <Polygon points={pixels.map(p => p.join(',')).join(' ')}
            fill={overlay ? '#ffcc0010' : '#00845444'} stroke={overlay ? '#ffdf50' : '#005834'} strokeWidth={3} />}
          {pixels.length === 2 && <Polyline points={pixels.map(p => p.join(',')).join(' ')}
            stroke="#005834" strokeWidth={3} />}
          {pixels.map(([cx, cy], i) => <Circle key={i} cx={cx} cy={cy} r={13}
            fill={i === 0 ? '#8e1743' : '#1146bd'} stroke="white" strokeWidth={3} />)}
          {pixels.map(([cx, cy], i) => <SvgText key={'n' + i} x={cx} y={cy + 4}
            fontSize={11} fontWeight="bold" textAnchor="middle" fill="white">{String(i + 1)}</SvgText>)}
          {!readOnly && closestPin(pixels, width / 2, height / 2) < 0 && [5, 2].map(weight => {
            const stroke = weight === 5 ? 'white' : '#bd2515'
            return <React.Fragment key={weight}>
              <Line x1={width / 2 - 16} x2={width / 2 + 16} y1={height / 2} y2={height / 2}
                stroke={stroke} strokeWidth={weight} />
              <Line x1={width / 2} x2={width / 2} y1={height / 2 - 16} y2={height / 2 + 16}
                stroke={stroke} strokeWidth={weight} />
            </React.Fragment>
          })}
        </Svg>
        <View style={{ position: 'absolute', bottom: 7, right: 7, padding: 4, borderRadius: 4, backgroundColor: '#ffffffde' }}>
          <Text style={{ color: '#14382F', fontSize: 11, textAlign: 'center' }}>{scale.label}</Text>
          <View style={{ width: scale.width, borderBottomWidth: 2, borderColor: '#14382F' }} />
        </View>
        </View>
      </View>
    </View>
    <Text accessibilityRole="link" onPress={() => Linking.openURL('https://www.openstreetmap.org/copyright')}
      style={{ color: '#589878' }}>© OpenStreetMap contributors</Text>
  </>
}
