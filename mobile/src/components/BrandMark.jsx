import React from 'react'
import { Image } from 'react-native'

export default function BrandMark({ size = 40 }) {
  return <Image source={require('../assets/icons/Logo.png')} accessible={false}
    style={{ width: size, height: size, borderRadius: size * 0.26 }} />
}
