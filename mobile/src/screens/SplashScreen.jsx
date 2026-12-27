import React, { useEffect, useRef, useState } from 'react'
import { Animated, Easing, StatusBar, StyleSheet, View } from 'react-native'
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg'
import PlantLoader, { nativeDriver, phase, useReducedMotion } from '../components/PlantLoader'

function Sunrise({ clock }) {
  return (
    <View style={styles.mark}>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: phase(clock, 0, 0.36),
        transform: [{ translateY: phase(clock, 0, 0.42, 34, 0) }] }]}>
        <Svg width={144} height={144} viewBox="0 0 100 100">
          <Circle cx={32} cy={29} r={8} fill="#FFC76B" />
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: phase(clock, 0, 0.22),
        transform: [{ translateY: phase(clock, 0, 0.36, 9, 0) }] }]}>
        <Svg width={144} height={144} viewBox="0 0 100 100">
          <Path fill="#F4FFEC" d="M18 42C32 42 42 49 47 60C39 55 30 53 22 53C20 50 19 46 18 42Z M19 57C36 57 54 65 62 79C57 81 51 82 46 81C40 72 32 68 24 66Z" />
          <Path fill="#57CFAD" d="M51 61C62 60 73 55 81 49C80 61 75 71 67 76C63 70 58 65 51 61Z" />
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, {
        transform: [{ scale: clock.interpolate({ inputRange: [0, 0.18, 0.58, 0.72, 1], outputRange: [0, 0, 1.06, 1, 1] }) },
          { rotate: phase(clock, 0.18, 0.62, '24deg', '0deg') }],
      }]}>
        <Svg width={144} height={144} viewBox="0 0 100 100">
          <Defs><LinearGradient id="leaf" x2="30%" y2="100%" x1="0%" y1="0%">
            <Stop offset="0" stopColor="#E1F996" /><Stop offset="1" stopColor="#90DA72" />
          </LinearGradient></Defs>
          <Path fill="url(#leaf)" d="M41 50C41 30 55 21 79 19C78 41 69 55 48 55C53 46 60 38 68 31C57 36 49 42 41 50Z" />
        </Svg>
      </Animated.View>
    </View>
  )
}

export default function SplashScreen({ loading, onAnimationComplete }) {
  const reduced = useReducedMotion()
  const clock = useRef(new Animated.Value(0)).current
  const opacity = useRef(new Animated.Value(1)).current
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (reduced === null) return
    if (reduced || ready) {
      clock.setValue(1)
      setReady(true)
      return
    }
    const intro = Animated.timing(clock, {
      toValue: 1, duration: 1250, easing: Easing.linear, useNativeDriver: nativeDriver,
    })
    intro.start(({ finished }) => { if (finished) setReady(true) })
    return () => intro.stop()
  }, [clock, reduced, ready])

  useEffect(() => {
    if (!ready || loading) return
    if (reduced) return onAnimationComplete()
    const exit = Animated.timing(opacity, { toValue: 0, duration: 230, useNativeDriver: nativeDriver })
    exit.start(({ finished }) => { if (finished) onAnimationComplete() })
    return () => exit.stop()
  }, [ready, loading, opacity, reduced, onAnimationComplete])

  return (
    <Animated.View style={[styles.root, { opacity }]} accessibilityViewIsModal>
      <StatusBar backgroundColor="#07473D" barStyle="light-content" />
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} viewBox="0 0 400 800" preserveAspectRatio="none">
        <Defs><LinearGradient id="dawn" x1="0%" y1="0%" x2="40%" y2="100%">
          <Stop offset="0" stopColor="#12614E" /><Stop offset="1" stopColor="#032F2D" />
        </LinearGradient></Defs>
        <Rect width={400} height={800} fill="url(#dawn)" />
        <Path fill="#115548" d="M0 670Q140 736 400 600V800H0Z" />
        <Path fill="#0B423B" d="M0 630Q250 681 400 784V800H0Z" />
        <Path fill="#073732" d="M0 800Q170 706 400 675V800Z" />
      </Svg>
      <Sunrise clock={clock} />
      <Animated.Text style={[styles.title, { opacity: phase(clock, 0.39, 0.78),
        transform: [{ translateY: phase(clock, 0.39, 0.78, 14, 0) }] }]}>AgroAssist</Animated.Text>
      <View style={styles.wait}>{loading && ready && <PlantLoader color="#DFFA98" size={30} />}</View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, backgroundColor: '#07473D', alignItems: 'center', justifyContent: 'center', zIndex: 9999 },
  mark: { width: 144, height: 144 },
  title: { color: '#F4FFEC', fontSize: 34, fontWeight: '800', letterSpacing: -1 },
  wait: { height: 56, justifyContent: 'flex-end' },
})
