import React from 'react'
import { useTheme } from '../context/ThemeContext'
import Svg, { Path, Circle } from 'react-native-svg'

const paths = {
  back: 'M20 12H4m7-7-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  phone: 'M6 4q0-2 2-2h8q2 0 2 2v16q0 2-2 2H8q-2 0-2-2z M11 18h2',
  mail: 'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2z M3 7l9 6 9-6',
  edit: 'M14 5l5 5 M4 20l1-5L17 3q1-1 2 0l2 2q1 1 0 2L9 19z',
  area: 'M3 3h18v18H3z M8 3v4 M13 3v3 M3 9h4 M3 14h3',
  chart: 'M3 3v18h18 M8 16v-4 M13 16V6 M18 16V9',
  trash: 'M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7',
  calendar: 'M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4 M8 15h3',
  logout: 'M11 3H4v18h7 M9 12h12m-5-5 5 5-5 5',
  camera: 'M3 7h4l2-3h6l2 3h4q1 0 1 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 1-2 M8 13a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  photo: 'M3 3h18v18H3z M3 17l5-5 4 4 5-6 4 5 M7 8a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
  shield: 'M12 2l9 4v5q0 7-9 11-9-4-9-11V6z M8 12l3 3 5-6',
  list: 'M8 5H4v17h16V5h-4 M8 3h8v4H8z M8 12h8 M8 16h6',
  flask: 'M9 3h6 M10 3v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3 M8 14h8',
  pulse: 'M2 12h5l3-9 4 18 3-9h5',
  attach: 'M9 13l7-7q2-2 4 0t0 4L10 20a5 5 0 0 1-7-7L14 2 M7 16l9-9',
  send: 'M3 3l19 9-19 9 3-9z M6 12h9',
  eye: 'M2 12Q12-4 22 12 12 28 2 12 M9 12a3 3 0 1 1 6 0 3 3 0 1 1-6 0',
  eyeOff: 'M3 3l18 18 M3 9l-1 3q6 9 14 6 M9 6q7-3 13 6l-2 3',
  wheat: 'M3 21L18 6 M14 10q-1-7 7-7 0 8-7 7 M10 14Q4 13 6 7q5 2 4 7 M10 14q6-1 7 4-5 2-7-4',
  fruit: 'M12 7C0 1 0 21 12 21S24 1 12 7 M12 7l-2-4 M8 6l4 2 4-4',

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
  const { colors } = useTheme()
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color || colors.primary}
      strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden={true}>
      {name === 'sun' && <Circle cx={12} cy={12} r={4} />}
      {name === 'globe' && <Circle cx={12} cy={12} r={10} />}
      <Path d={paths[name]} />
    </Svg>
  )
}
