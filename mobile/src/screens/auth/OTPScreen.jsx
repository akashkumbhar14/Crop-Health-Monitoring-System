import PlantLoader from '../../components/PlantLoader'
import Icon from '../../components/Icon'
import { useLanguage } from '../../context/LanguageContext'
import { useTheme } from '../../context/ThemeContext'
import { useThemedStyles } from '../../context/ThemeContext'
import React, { useState, useRef, useEffect } from 'react'
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  ScrollView, StatusBar, Platform
} from 'react-native'
import Input from '../../components/Input'
import { validPassword } from '../../services/login'
import { verifyOTP, sendOTP, resetPassword } from '../../services/api'
import { useAuth } from '../../context/AuthContext'

export default function OTPScreen({ navigation, route }) {
  const { t, notify, language, locale } = useLanguage()
  const styles = useThemedStyles(baseStyles)
  const { dark } = useTheme()
  const { phone, reset = false } = route.params
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const email = phone.includes('@')
  const cooldown = email ? 60 : 30
  const [delivery, setDelivery] = useState(route.params.delivery)
  const [resending, setResending] = useState(false)
  const { login } = useAuth()
  const [otp, setOtp] = useState('')
  const [loading, setLoading] = useState(false)
  const [timer, setTimer] = useState(cooldown)
  const input = useRef(null)

  useEffect(() => {
    const focus = setTimeout(() => input.current?.focus(), 300)
    const interval = setInterval(() => {
      setTimer(prev => prev > 0 ? prev - 1 : 0)
    }, 1000)
    return () => { clearTimeout(focus); clearInterval(interval) }
  }, [])

  const handleVerify = async () => {
    if (loading || resending) return
    const otpStr = otp
    if (otpStr.length < 6) {
      notify('Error', 'Please enter the complete 6-digit OTP')
      return
    }
    setLoading(true)
    try {
      if (reset) {
        if (!validPassword(password)) return notify('Error', 'Use 12 to 128 characters.')
        if (password !== confirm) return notify('Error', 'Passwords do not match.')
        const result = await resetPassword(phone, otpStr, password)
        if (!result.message) return notify('Error', result.status === 400 ? 'Invalid OTP' : 'Verification unavailable. Try again.')
        navigation.goBack()
        notify('AgroAssist', 'Password updated. Sign in again.')
        return
      }
      const res = await verifyOTP(phone, otpStr)
      if (res.access_token) {
        await login(res.access_token, res.refresh_token)
        // The auth navigator switches stacks when the profile loads.
      } else {
        notify('Error', res.status === 503 ? 'Verification unavailable. Try again.' : 'Invalid OTP')
      }
    } catch (e) {
      notify('Error', 'Network error. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleResend = async () => {
    if (timer > 0 || resending || loading) return
    setResending(true)
    try {
      const res = await sendOTP(phone, language, reset)
      if (!res.message) {
        notify('Error', res.status === 429 ? 'Too many requests. Try again later.' : 'Delivery unavailable. Try the other login method.')
        return
      }
      setDelivery(res.delivery)
      setTimer(cooldown)
      setOtp('')
      input.current?.focus()
    } catch {
      notify('Error', 'Network error. Please try again.')
    } finally {
      setResending(false)
    }
  }

  return (
    <View style={styles.root}>
      <StatusBar backgroundColor={dark ? "#18231D" : "#EFF6EE"} barStyle={dark ? "light-content" : "dark-content"} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.inner, { paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 }]}>

        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={6} style={styles.backBtn}
          accessibilityRole="button" accessibilityLabel={t('Go back')}>
          <Icon name="back" size={21} />
        </TouchableOpacity>

        <View style={styles.heroSection}>
          <View style={styles.iconCircle}>
            <Icon name={email ? 'mail' : 'phone'} size={34} />
          </View>
          <Text style={styles.title}>{t(reset ? 'Reset password' : 'Verify OTP')}</Text>
          <Text style={styles.subtitle}>{t(delivery === 'preview' ? 'Demo code: 123456' : delivery === 'console'
            ? 'Local test. Enter the code from the backend terminal.'
            : reset ? 'If registered, a reset code will be sent to' : 'Enter the 6-digit code sent to')}</Text>
          <Text style={styles.phone}>{email ? phone.replace(/^(.).*@/, '$1•••@') : phone}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardLabel}>{t("Enter OTP")}</Text>

          <TextInput
            ref={input} value={otp} onChangeText={text => setOtp(text.replace(/[^0-9]/g, '').slice(0, 6))}
            accessibilityLabel={t('Enter OTP')} autoComplete="one-time-code" inputMode="numeric"
            editable={!loading && !resending} onSubmitEditing={handleVerify}
            style={styles.otpBox}
          />

          {reset && <>
            <Input label={t('New password')} placeholder={t('Use 12 to 128 characters.')} secureTextEntry
              value={password} onChangeText={setPassword} style={{ marginTop: 16 }} />
            <Input label={t('Confirm password')} secureTextEntry value={confirm}
              onChangeText={setConfirm} onSubmitEditing={handleVerify} />
          </>}
          <TouchableOpacity
            onPress={handleVerify}
            disabled={loading || resending}
            style={[styles.verifyBtn, loading && styles.verifyBtnDisabled]}
            activeOpacity={0.85}
          >
            {loading
              ? <PlantLoader color="#fff" size="small" />
              : <Text style={styles.verifyBtnText}>{t(reset ? 'Reset password' : 'Verify OTP')}</Text>
            }
          </TouchableOpacity>

          <View style={styles.resendRow}>
            <Text style={styles.resendLabel}>{t("Didn't receive OTP?")}</Text>
            <TouchableOpacity onPress={handleResend} disabled={timer > 0 || resending || loading}>
              <Text style={[styles.resendTimer, timer === 0 && styles.resendActive]}>
                {timer > 0 ? `${t('Resend OTP')} · ${timer}` : t('Resend OTP')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.changeBtn}>
          <Text style={styles.changeBtnText}>{t(email ? 'Change email' : 'Change Number')}</Text>
        </TouchableOpacity>

      </ScrollView>
    </View>
  )
}

const baseStyles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#EFF6EE',
  },
  inner: {
    flexGrow: 1,
    alignSelf: 'center',
    width: '100%',
    maxWidth: 520,
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  backBtn: {
    marginTop: 12,
    marginBottom: 8,
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroSection: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#DCF0DC',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    color: '#1A3A1A',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    color: '#4A6741',
    marginBottom: 4,
  },
  phone: {
    fontSize: 15,
    fontWeight: '700',
    color: '#2E6B2E',
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  cardLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1A3A1A',
    marginBottom: 14,
  },
  otpBox: {
    minHeight: 54,
    width: '100%',
    marginBottom: 16,
    letterSpacing: 10,
    borderRadius: 12,
    backgroundColor: '#E8F5E9',
    fontSize: 18,
    fontWeight: '700',
    color: '#1A3A1A',
    textAlign: 'center',
  },
  verifyBtn: {
    backgroundColor: '#3A7D3A',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginBottom: 14,
  },
  verifyBtnDisabled: { opacity: 0.6 },
  verifyBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  resendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  resendLabel: {
    fontSize: 13,
    color: '#4A6741',
  },
  resendTimer: {
    fontSize: 13,
    fontWeight: '700',
    color: '#4A6741',
  },
  resendActive: { color: '#2E6B2E' },
  changeBtn: {
    alignItems: 'center',
    marginTop: 20,
  },
  changeBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2E6B2E',
  },
})
