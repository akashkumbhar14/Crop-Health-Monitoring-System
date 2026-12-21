import { useLanguage } from '../../context/LanguageContext'
import { useThemedStyles } from '../../context/ThemeContext'
import React, { useState } from 'react'
import { View, Text, StyleSheet, ScrollView, Alert, TouchableOpacity } from 'react-native'
import { COLORS, SIZES, FONTS, RADIUS, SHADOWS } from '../../constants/theme'
import Button from '../../components/Button'
import Input from '../../components/Input'
import { completeProfile } from '../../services/api'
import { useAuth } from '../../context/AuthContext'

const LANGUAGES = [
  { label: 'English', value: 'english', flag: '🇬🇧' },
  { label: 'मराठी', value: 'marathi', flag: '🇮🇳' },
  { label: 'हिंदी', value: 'hindi', flag: '🇮🇳' },
]

export default function CompleteProfileScreen({ navigation, route }) {
  const { language: preferred } = useLanguage()
  const [language, setLanguage] = useState(preferred)
  const { t, notify } = useLanguage(language)
  const styles = useThemedStyles(baseStyles)
  const { farmer, updateFarmer, logout } = useAuth()
  const phone = farmer?.phone || route.params?.phone
  const [name, setName] = useState('')

  const [loading, setLoading] = useState(false)

  const handleSubmit = async () => {
    if (loading) return
    if (name.trim().length < 2 || name.trim().length > 100) {
      notify('Error', 'Name must be between 2 and 100 characters.')
      return
    }
    setLoading(true)
    try {
      const res = await completeProfile({ phone, name: name.trim(), language })
      if (res.id) {
        updateFarmer(res)
      } else {
        notify('Error', 'Failed to save profile')
      }
    } catch (e) {
      notify('Error', 'Network error. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <View style={styles.iconCircle}>
          <Text style={styles.icon}>👨‍🌾</Text>
        </View>
        <Text style={styles.title}>{t("Complete Profile")}</Text>
        <Text style={styles.subtitle}>{t("Tell us about yourself")}</Text>
      </View>

      <View style={[styles.card, SHADOWS.large]}>
        <Input
          label={t("Your Name")}
          value={name}
          onChangeText={setName}
          placeholder={t("Enter your full name")}
          autoCapitalize="words"
        />

        <Text style={styles.sectionLabel}>{t("Preferred Language")}</Text>
        <View style={styles.languageRow}>
          {LANGUAGES.map(lang => (
            <TouchableOpacity
              key={lang.value}
              onPress={() => setLanguage(lang.value)}
              style={[styles.langBtn, language === lang.value && styles.langBtnActive]}
            >
              <Text style={styles.langFlag}>{lang.flag}</Text>
              <Text style={[styles.langLabel, language === lang.value && styles.langLabelActive]}>
                {lang.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Button title={t("Start Farming 🌾")} onPress={handleSubmit} loading={loading} style={styles.btn} />
        <Button title={t('Change Number')} variant="outline" onPress={logout} disabled={loading} style={styles.btn} />
      </View>
    </ScrollView>
  )
}

const baseStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { alignSelf: 'center', width: '100%', maxWidth: 520, padding: 24, paddingTop: 60 },
  header: { alignItems: 'center', marginBottom: 32 },
  iconCircle: { width: 90, height: 90, borderRadius: 45, backgroundColor: COLORS.surface, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  icon: { fontSize: 44 },
  title: { fontSize: SIZES.xxxl, fontWeight: FONTS.bold, color: COLORS.textPrimary },
  subtitle: { fontSize: SIZES.base, color: COLORS.textMuted, marginTop: 6 },
  card: { backgroundColor: '#fff', borderRadius: RADIUS.xxl, padding: 24, borderWidth: 1, borderColor: COLORS.border },
  sectionLabel: { fontSize: SIZES.sm, fontWeight: FONTS.semiBold, color: COLORS.textSecondary, marginBottom: 12 },
  languageRow: { flexDirection: 'row', gap: 10, marginBottom: 24 },
  langBtn: {
    flex: 1, alignItems: 'center', paddingVertical: 14,
    borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  langBtnActive: { borderColor: COLORS.primaryMid, backgroundColor: '#E8F5E9' },
  langFlag: { fontSize: 22, marginBottom: 4 },
  langLabel: { fontSize: SIZES.sm, fontWeight: FONTS.medium, color: COLORS.textMuted },
  langLabelActive: { color: COLORS.primary, fontWeight: FONTS.bold },
  btn: { marginTop: 8 },
})
