import PlantLoader from '../../components/PlantLoader'
import BrandMark from '../../components/BrandMark'
import Icon from '../../components/Icon'
import { LANGUAGES, useLanguage } from '../../context/LanguageContext'
import { useTheme, useThemedStyles } from '../../context/ThemeContext'
import React, { useState } from 'react'
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, TextInput, KeyboardAvoidingView,
  Platform, StatusBar
} from 'react-native'
import { COLORS } from '../../constants/theme'
import Input from '../../components/Input'
import { useAuth } from '../../context/AuthContext'
import { indianMobile } from '../../services/login'
import { sendOTP, passwordLogin } from '../../services/api'

export default function PhoneScreen({ navigation }) {
  const { t, notify, language, changeLanguage, changing } = useLanguage()
  const styles = useThemedStyles(baseStyles)
  const { dark, colors } = useTheme()
  const { login } = useAuth()
  const [usePassword, setUsePassword] = useState(false)
  const [password, setPassword] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [byEmail, setByEmail] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [focused, setFocused] = useState(false)

  const submit = () => handleSubmit(false)
  const handleSubmit = async reset => {
    if (loading) return
    if (byEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address')
      return
    }
    if (!byEmail && !/^[6-9][0-9]{9}$/.test(phone)) {
      setError('Please enter a valid phone number')
      return
    }
    setError('')
    setLoading(true)
    try {
      const formatted = byEmail ? email.trim().toLowerCase() : `+91${phone}`
      if (usePassword && !reset) {
        if (!password) return setError('Enter your password')
        const result = await passwordLogin(formatted, password)
        if (result.access_token) return await login(result.access_token, result.refresh_token)
        return setError(result.status === 429 ? 'Too many requests. Try again later.' :
          [401, 422].includes(result.status) ? 'Incorrect email or password.' : 'Sign-in unavailable. Try again.')
      }
      const res = await sendOTP(formatted, language, reset)
      if (res.message) {
        setPassword('')
        navigation.navigate('OTP', { phone: formatted, delivery: res.delivery, reset })
      } else {
        notify('Error', res.status === 429 ? 'Too many requests. Try again later.' :
          res.status === 403 && !byEmail ? 'SMS unavailable for this number. Try email.' :
          res.status === 503 ? 'Delivery unavailable. Try the other login method.' :
          byEmail && res.status === 422 ? 'Enter a valid email address' : 'Failed to send OTP')
      }
    } catch (e) {
      notify('Error', 'Network error. Please check your connection.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <View style={styles.root}>
      <StatusBar backgroundColor={dark ? "#18231D" : "#EFF6EE"} barStyle={dark ? "light-content" : "dark-content"} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.container}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View accessibilityLabel={t('Language')} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginBottom: 12 }}>
            {LANGUAGES.map(({ value, label }) => (
              <TouchableOpacity key={value} accessibilityRole="radio" accessibilityState={{ checked: language === value }}
                disabled={loading || changing} style={{ paddingHorizontal: 10, minHeight: 44, justifyContent: 'center' }}
                onPress={() => changeLanguage(value).catch(() => notify('Error', 'Request failed. Try again.'))}>
                <Text style={{ color: language === value ? colors.primary : colors.textSecondary,
                  fontWeight: language === value ? '700' : '400', textDecorationLine: language === value ? 'underline' : 'none' }}>
                  {label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          {/* Hero */}
          <View style={styles.heroSection}>
            <View style={{ marginBottom: 14 }}><BrandMark size={82} /></View>
            <Text style={styles.appName}>AgroAssist</Text>
            <Text style={styles.tagline}>{t("Smart Crop Health Monitoring")}</Text>
          </View>

          {/* Card */}
          <View style={styles.card}>
            <View style={{ flexDirection: 'row', gap: 6, marginBottom: 20 }}>
              {[true, false].map(mode => {
                const selected = mode === byEmail
                return <TouchableOpacity key={String(mode)} accessibilityRole="tab"
                  accessibilityState={{ selected }} disabled={loading}
                  onPress={() => { setByEmail(mode); setUsePassword(false); setPassword(''); setError(''); setFocused(false) }}
                  style={{ flex: 1, alignItems: 'center', padding: 12, borderRadius: 12,
                    backgroundColor: selected ? '#286534' : dark ? '#243C32' : '#EBF3EB' }}>
                  <Text style={{ fontWeight: '700', color: selected ? '#fff' : dark ? '#D9EBDD' : '#285635' }}>
                    {t(mode ? 'Email' : 'Mobile')}
                  </Text>
                </TouchableOpacity>
              })}
            </View>
            <Text style={styles.cardLabel}>{t(byEmail ? 'Email address' : 'Enter Mobile Number')}</Text>

            <View style={[styles.phoneRow, focused && styles.phoneRowFocused, error ? styles.phoneRowError : null]}>
              {byEmail ? <TextInput key="email" value={email} editable={!loading}
                onChangeText={value => { setEmail(value); setError('') }}
                accessibilityLabel={t('Email address')} autoComplete="email"
                autoCapitalize="none" autoCorrect={false} keyboardType="email-address"
                onSubmitEditing={submit} placeholder="farmer@example.com"
                placeholderTextColor={COLORS.textMuted} maxLength={254}
                onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
                style={styles.phoneInput} /> : <>
              <View style={styles.countryCode}>
                <Icon name="phone" size={16} />
                <Text style={styles.countryCodeText}>+91</Text>
              </View>
              <View style={styles.divider} />
              <TextInput
                value={phone} editable={!loading}
                onChangeText={(t) => { setPhone(indianMobile(t)); setError('') }}
                accessibilityLabel={t("Enter Mobile Number")}
                autoComplete="tel-national"
                onSubmitEditing={submit}
                placeholder="98765 43210"
                placeholderTextColor={COLORS.textMuted}
                keyboardType="phone-pad"
                maxLength={24}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                style={styles.phoneInput}
              />
              </>}
            </View>
            {usePassword ? <>
              <Input label={t('Password')} secureTextEntry value={password}
                onChangeText={value => { setPassword(value); setError('') }}
                onSubmitEditing={submit} style={{ marginBottom: 0 }} />
              <TouchableOpacity accessibilityRole="button" disabled={loading}
                onPress={() => handleSubmit(true)} style={{ paddingVertical: 12, alignSelf: 'flex-end' }}>
                <Text style={{ color: colors.primary, fontWeight: '600' }}>{t('Forgot password?')}</Text>
              </TouchableOpacity>
            </> : <Text style={{ color: colors.textSecondary, marginBottom: 16, fontSize: 13 }}>
              {t('Verify with a code to sign in or create an account.')}
            </Text>}
            {error ? <Text style={styles.errorText}>{t(error)}</Text> : null}

            <TouchableOpacity
              onPress={submit}
              disabled={loading}
              style={[styles.sendBtn, loading && styles.sendBtnDisabled]}
              activeOpacity={0.85}
            >
              {loading ? (
                <PlantLoader color="#fff" size="small" />
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Text style={styles.sendBtnText}>{t(usePassword ? 'Sign in' : 'Send OTP')}</Text><Icon name="arrow" size={17} color="#fff" /></View>
              )}
            </TouchableOpacity>
            {byEmail && <TouchableOpacity accessibilityRole="button" disabled={loading}
              style={{ paddingTop: 18, alignItems: 'center' }}
              onPress={() => { setUsePassword(!usePassword); setPassword(''); setError('') }}>
              <Text style={{ color: colors.primary, fontWeight: '700' }}>
                {t(usePassword ? 'Use a code or create an account' : 'Sign in with password')}
              </Text>
            </TouchableOpacity>}
          </View>

          {/* Feature Pills */}
          <View style={styles.pillsRow}>
            {[
              { icon: 'wheat', text: 'AI Detection' },
              { icon: 'cloud', text: 'Weather' },
              { icon: 'globe', text: 'Multilingual' },
            ].map((f, i) => (
              <View key={i} style={styles.pill}>
                <Icon name={f.icon} size={16} />
                <Text style={styles.pillText}>{t(f.text)}</Text>
              </View>
            ))}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}


const baseStyles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#EFF6EE',
  },
  flex: { flex: 1 },
  container: {
    flexGrow: 1,
    paddingHorizontal: 28,
    paddingTop: 60,
    paddingBottom: 40,
    justifyContent: 'center',
  },

  // Hero
  heroSection: {
    alignItems: 'center',
    marginBottom: 36,
  },
  appName: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1A3A1A',
    letterSpacing: 0.3,
  },
  tagline: {
    fontSize: 13,
    color: '#4A6741',
    marginTop: 4,
    fontWeight: '400',
  },

  // Card
  card: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 20,
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  cardLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: '#4A6741',
    marginBottom: 10,
    letterSpacing: 0.2,
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#D0E8CC',
    borderRadius: 12,
    backgroundColor: '#F7FBF6',
    marginBottom: 14,
    overflow: 'hidden',
  },
  phoneRowFocused: {
    borderColor: '#2E6B2E',
    backgroundColor: '#fff',
  },
  phoneRowError: {
    borderColor: '#C62828',
  },
  countryCode: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 14,
    gap: 4,
  },
  countryCodeText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1A3A1A',
  },
  chevron: {
    fontSize: 10,
    color: '#4A6741',
    marginLeft: 2,
  },
  divider: {
    width: 1,
    height: 24,
    backgroundColor: '#D0E8CC',
  },
  phoneInput: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 16,
    color: '#1A3A1A',
    fontWeight: '400',
  },
  errorText: {
    fontSize: 11,
    color: '#C62828',
    marginBottom: 10,
    marginTop: -8,
  },
  sendBtn: {
    backgroundColor: '#2E6B2E',
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.6,
  },
  sendBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: 0.3,
  },

  // Pills
  pillsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#fff',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#C8E6C9',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  pillText: {
    fontSize: 12,
    color: '#2E6B2E',
    fontWeight: '500',
  },
})
