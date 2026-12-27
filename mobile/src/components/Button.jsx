import PlantLoader from './PlantLoader'
import { useTheme } from '../context/ThemeContext'
import React from 'react'
import { TouchableOpacity, Text, StyleSheet, View } from 'react-native'
import { COLORS, RADIUS, FONTS, SIZES } from '../constants/theme'

export default function Button({ title, onPress, variant = 'primary', loading, disabled, icon, style, textStyle }) {
  const { colors } = useTheme()
  const isOutline = variant === 'outline'
  const isDanger = variant === 'danger'

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ busy: !!loading, disabled: !!disabled || !!loading }}
      onPress={onPress}
      disabled={disabled || loading}
      style={[
        styles.base,
        isOutline ? [styles.outline, { borderColor: colors.primary }] : isDanger ? styles.danger : styles.primary,
        (disabled || loading) && styles.disabled,
        style,
      ]}
      activeOpacity={0.85}
    >
      {loading ? (
        <PlantLoader color={isOutline ? colors.primary : '#fff'} size="small" />
      ) : (
        <View style={styles.row}>
          {icon && <View style={styles.iconWrap}>{icon}</View>}
          <Text style={[
            styles.text,
            isOutline ? { color: colors.primary } : styles.textSolid,
            textStyle,
          ]}>
            {title}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  base: { minHeight: 48, paddingVertical: 12, paddingHorizontal: 20, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: COLORS.primaryMid },
  outline: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: COLORS.primaryMid },
  danger: { backgroundColor: COLORS.error },
  disabled: { opacity: 0.5 },
  row: { flexDirection: 'row', alignItems: 'center' },
  iconWrap: { marginRight: 8 },
  text: { lineHeight: 24, textAlign: "center", flexShrink: 1, fontSize: SIZES.base, fontWeight: FONTS.semiBold },
  textSolid: { color: '#fff' },
})
