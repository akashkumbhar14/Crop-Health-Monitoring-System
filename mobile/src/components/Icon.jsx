import React from 'react'
import Svg, { Path, Circle } from 'react-native-svg'

const paths = {
  refresh: 'M20 11a8 8 0 1 0-1 5 M20 5v6h-6',
  pin: 'M12 22Q4 14 4 10a8 8 0 1 1 16 0q0 4-8 12z M12 7a3 3 0 1 1 0 6 3 3 0 1 1 0-6',
  cloud: 'M6 18a4 4 0 1 1 0-8 6 6 0 0 1 12 0 4 4 0 1 1 0 8z',
  rain: 'M5 15a4 4 0 0 1 1-8 6 6 0 0 1 12 0 4 4 0 0 1 1 8 M9 14l-2 5 M14 14l-3 8 M17 17l-1 3',
  storm: 'M5 15a4 4 0 0 1 1-8 6 6 0 0 1 12 0 4 4 0 0 1 1 8 M13 10l-4 6h6l-4 6',
  water: 'M12 2Q5 11 5 14a7 7 0 0 0 14 0q0-3-7-12Z M9 14q0 3 3 3',
  layers: 'M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5',
  external: 'M5 19 19 5 M7 5h12v12',
  Home: 'M3 4h7v7H3z M14 4h7v4h-7z M3 15h7v5H3z M14 12h7v8h-7z',
  Community: 'M3 21v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2 M9 3a4 4 0 1 1 0 8 4 4 0 1 1 0-8 M16 4a4 4 0 0 1 0 7 M17 15q4 1 4 6',
  Market: 'M4 8h16l1 13H3L4 8z M8 10V7a4 4 0 0 1 8 0v3',
  Profile: 'M12 3a4 4 0 1 1 0 8 4 4 0 1 1 0-8 M4 21a8 7 0 0 1 16 0',
  Predict: 'M3 8V5q0-2 2-2h3 M16 3h3q2 0 2 2v3 M21 16v3q0 2-2 2h-3 M8 21H5q-2 0-2-2v-3 M8 16Q5 9 17 7q0 12-9 9l5-5',
  Chat: 'M5 18a9 9 0 1 1 4 2L3 22z M8 10h8 M8 14h5',
  moon: 'M20.8 14.4A9 9 0 0 1 9.6 3.2a9 9 0 1 0 11.2 11.2Z',
  sun: 'M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1.5 1.5 M17.5 17.5 19 19 M5 19l1.5-1.5 M17.5 6.5 19 5',
  globe: 'M2 12h20 M12 2C6 7 6 17 12 22 18 17 18 7 12 2Z',
  bell: 'M5 11a7 7 0 1 1 14 0c0 3 1 4 2 6H3c1-2 2-3 2-6 M10 20q2 3 4 0 M12 2v2',
  down: 'M6 9l6 6 6-6',
  close: 'M5 5l14 14 M5 19 19 5',
  check: 'M4 12l5 5L20 6',
  sprout: 'M12 21v-6Q2 16 2 6q10 0 10 9c0-7 3-12 10-12q0 10-10 10',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
}

export default function Icon({ name, color, size = 22 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color}
      strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" accessible={false}>
      {name === 'sun' && <Circle cx={12} cy={12} r={4} />}
      {name === 'globe' && <Circle cx={12} cy={12} r={10} />}
      <Path d={paths[name]} />
    </Svg>
  )
}
