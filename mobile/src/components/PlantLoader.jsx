import React, { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { useLanguage } from '../context/LanguageContext'

export const nativeDriver = Platform.OS !== 'web'

export function useReducedMotion() {
  const [reduced, setReduced] = useState(null)
  useEffect(() => {
    if (Platform.OS === 'web') {
      const query = window.matchMedia('(prefers-reduced-motion: reduce)')
      const update = () => setReduced(query.matches)
      update()
      query.addEventListener?.('change', update)
      return () => query.removeEventListener?.('change', update)
    }
    let active = true
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced)
    AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (active) setReduced(value)
    }).catch(() => { if (active) setReduced(true) })
    return () => { active = false; subscription.remove() }
  }, [])
  return reduced
}

export function phase(clock, from, to, start = 0, end = 1) {
  return clock.interpolate({ inputRange: [from, to], outputRange: [start, end], extrapolate: 'clamp' })
}

export default function PlantLoader({ size = 24, color = '#208556', style }) {
  const { t } = useLanguage()
  const reduced = useReducedMotion()
  const progress = useRef(new Animated.Value(0)).current
  useEffect(() => {
    if (reduced === null) return
    if (reduced) {
      progress.setValue(1)
      return
    }
    progress.setValue(0)
    const loop = Animated.loop(Animated.timing(progress, {
      toValue: 1, duration: 1650, easing: Easing.linear,
      isInteraction: false, useNativeDriver: nativeDriver,
    }))
    loop.start()
    return () => loop.stop()
  }, [progress, reduced])

  // Grow from the soil line, then unfold each leaf around the stem joint.
  const grow = phase(progress, 0, 0.35, 0.08, 1)
  const fade = progress.interpolate({ inputRange: [0, 0.78, 1], outputRange: [1, 1, 0] })
  const diameter = size === 'large' ? 48 : size === 'small' ? 21 : size
  const leaf = (d, delay, opacity) => (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity, transform: [{ scale: phase(progress, delay, delay + 0.32) }] }]}>
      <Svg width={diameter} height={diameter} viewBox="0 0 32 32"><Path fill={color} d={d} /></Svg>
    </Animated.View>
  )
  return (
    <View style={[styles.center, style]} accessible accessibilityRole="progressbar"
      accessibilityLabel={t('Please wait...')} accessibilityState={{ busy: true }}>
      <View style={{ width: diameter, height: diameter }}>
        <Svg width={diameter} height={diameter} viewBox="0 0 32 32">
          <Path fill={color} d="M5 29Q16 21 27 29Z" />
        </Svg>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: reduced === false ? fade : 1 }]}>
          <Animated.View style={{ position: 'absolute', width: '8%', left: '46%', top: '45%', height: '40%',
            borderRadius: 8, backgroundColor: color, transformOrigin: 'center bottom', transform: [{ scaleY: grow }] }} />
          {leaf('M16 17Q4 19 2 6Q15 6 16 17', 0.25, 0.75)}
          {leaf('M16 16Q15 3 30 2Q29 15 16 16', 0.39, 1)}
        </Animated.View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center' } })
