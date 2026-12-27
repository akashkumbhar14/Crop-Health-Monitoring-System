import { useLanguage } from '../context/LanguageContext'
import Icon from './Icon'
import { useTheme } from '../context/ThemeContext'
import React, { useState } from 'react'
import { View, TextInput, Text, StyleSheet, TouchableOpacity } from 'react-native'
import { COLORS, RADIUS, SIZES, FONTS } from '../constants/theme'

export default function Input({ label, value, onChangeText, placeholder, secureTextEntry, keyboardType, autoCapitalize, error, icon, style, inputStyle, onSubmitEditing, returnKeyType }) {
  const { t } = useLanguage()
  const { colors } = useTheme()
  const [focused, setFocused] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  return (
    <View style={[styles.wrapper, style]}>
      {label && <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>}
      <View style={[
        styles.container,
        { backgroundColor: colors.backgroundCard, borderColor: error ? colors.error : focused ? colors.primary : colors.border },

      ]}>
        {icon && <View style={styles.iconWrap}>{icon}</View>}
        <TextInput
          onSubmitEditing={onSubmitEditing}
          returnKeyType={returnKeyType}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          accessibilityLabel={label || placeholder}
          placeholderTextColor={colors.textMuted}
          autoCorrect={secureTextEntry ? false : undefined}
          secureTextEntry={secureTextEntry && !showPassword}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize || 'none'}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[styles.input, { color: colors.textPrimary }, inputStyle]}
        />
        {secureTextEntry && (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t(showPassword ? 'Hide password' : 'Show password')}
            onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
            <Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} />
          </TouchableOpacity>
        )}
      </View>
      {error && <Text accessibilityRole="alert" style={[styles.errorText, { color: colors.error }]}>{error}</Text>}
    </View>
  )
}

const styles = StyleSheet.create({
  wrapper: { marginBottom: 16 },
  label: { fontSize: SIZES.sm, fontWeight: FONTS.semiBold, color: COLORS.textSecondary, marginBottom: 6 },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
  },
  focused: { borderColor: COLORS.primaryMid, backgroundColor: '#FAFFFE' },
  errorBorder: { borderColor: COLORS.error },
  iconWrap: { marginRight: 10 },
  input: { flex: 1, minHeight: 50, fontSize: SIZES.base, color: COLORS.textPrimary },
  eyeBtn: { padding: 4 },
  errorText: { color: COLORS.error, fontSize: SIZES.sm, marginTop: 4 },
})
