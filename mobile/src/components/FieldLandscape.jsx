import React from 'react'
import { StyleSheet, View } from 'react-native'
import Svg, { Circle, Path, G, Defs, LinearGradient, Stop, Rect } from 'react-native-svg'

// Decorative field rows fade into the farm card so text stays readable.
export default function FieldLandscape({ wide, thumbnail = false }) {
  return (
    <View pointerEvents="none" accessible={false} style={[styles.art, { width: thumbnail ? '100%' : wide ? '60%' : '44%' }]}>
      <Svg width="100%" height="100%" viewBox="0 0 520 200" preserveAspectRatio="xMaxYMax slice">
        <Circle cx="432" cy="75" r="40" fill="#F8D982" />
        <Path fill="#478E68" d="M0 112 Q110 20 242 85 T520 59V200H0Z" />
        <Path fill="#85B969" d="M0 149 Q110 80 233 113 Q359 149 520 82V200H0Z" />
        <G fill="#164C39">
          {[314, 332, 470, 488].map((x, i) => (
            <Path key={x} transform={`translate(${x} ${i < 2 ? 128 : 104}) scale(${i % 2 ? 0.7 : 1})`}
              d="M-2 0v-9 Q-16-11 0-55Q16-11 2-9V0Z" />
          ))}
        </G>
        <Path fill="#D3DF87" d="M0 200Q230 74 520 130V200Z" />
        <Path fill="#639C4A" d="M30 200Q216 109 440 120Q220 116 96 200Z M142 200Q268 118 447 121Q282 124 206 200Z M251 200Q308 123 458 122Q331 128 310 200Z M351 200Q355 128 470 124Q379 135 411 200Z" />
        <Path fill="#296E45" d="M520 127Q392 141 322 200H520Z" />
        <Path fill="none" stroke="#73AC60" strokeWidth="6" d="M540 138Q430 148 371 204 M540 157Q465 164 422 204 M540 178Q500 179 475 204" />
      </Svg>
      {!thumbnail && <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id="fieldFade" x1="0" x2="1" y1="0" y2="0">
            <Stop offset={wide ? 0 : 0.22} stopColor="#135C40" />
            <Stop offset={wide ? '0.6' : '0.92'} stopColor="#135C40" stopOpacity="0" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#fieldFade)" />
      </Svg>}
    </View>
  )
}

const styles = StyleSheet.create({
  art: { position: 'absolute', right: 0, top: 0, bottom: 0 },
})
