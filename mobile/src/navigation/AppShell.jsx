import PlantLoader from '../components/PlantLoader'
import BrandMark from '../components/BrandMark'
import React, { createContext, useContext, useState } from 'react'
import {
  Modal, Pressable, ScrollView, StatusBar,
  StyleSheet, Text, View, useWindowDimensions,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { getFocusedRouteNameFromRoute } from '@react-navigation/native'
import { useTheme } from '../context/ThemeContext'
import { useAuth } from '../context/AuthContext'
import { LANGUAGES, useLanguage } from '../context/LanguageContext'
import { COLORS, SPACE, TYPE } from '../constants/theme'
import Icon from '../components/Icon'

const Alerts = createContext(null)
export const usePublishAlerts = () => useContext(Alerts)
const labels = { Farms: 'My Farms', Home: 'Overview', Community: 'Community', Profile: 'Profile', Market: 'Market', Predict: 'Scan Crop', Chat: 'AI Assistant' }
const main = ['Home', 'Market', 'Community', 'Profile']
const tools = ['Farms', 'Predict', 'Chat']
const mobile = ['Home', 'Community', 'Predict', 'Market', 'Profile']

function Brand({ compact }) {
  const { colors } = useTheme()
  return (
    <View style={styles.row}>
      <BrandMark size={36} />
      {!compact && <Text style={[styles.brand, { color: colors.primary }]}>AgroAssist</Text>}
    </View>
  )
}

function Control({ label, onPress, children, selected }) {
  const { colors } = useTheme()
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      accessibilityState={{ selected: !!selected }}
      style={({ hovered, pressed }) => [styles.control, (hovered || pressed || selected) && { backgroundColor: colors.surface }]}>
      {children}
    </Pressable>
  )
}

function Menu({ menu, close, alerts, inset }) {
  const { colors } = useTheme()
  const { language, t, changing, changeLanguage } = useLanguage()
  const [error, setError] = useState(false)
  const select = async value => {
    setError(false)
    try {
      await changeLanguage(value)
      close()
    } catch {
      setError(true)
    }
  }
  return (
    <Modal transparent visible animationType="fade" onRequestClose={close}>
      <View style={[styles.scrim, { backgroundColor: colors.overlay, paddingTop: inset + 12 }]}>
        <Pressable accessibilityLabel={t('Close')} onPress={close} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: colors.backgroundCard }]}>
          <View style={styles.row}>
            <Text style={[TYPE.heading, styles.grow, { color: colors.textPrimary }]}>{t(menu)}</Text>
            <Control label={t('Close')} onPress={close}><Icon name="close" color={colors.textSecondary} /></Control>
          </View>
          <ScrollView>
            {menu === 'Language' ? LANGUAGES.map(({ label, value }) => (
              <Pressable key={value} disabled={changing} accessibilityRole="radio"
                accessibilityState={{ checked: value === language, disabled: changing }}
                onPress={() => select(value)}
                style={({ hovered, pressed }) => [styles.option, (language === value || hovered || pressed) && { backgroundColor: colors.surface }]}>
                <Text style={[TYPE.body, styles.grow, { color: colors.textPrimary }]}>{label}</Text>
                {language === value && <Icon name="check" color={colors.primary} />}
              </Pressable>
            )) : alerts.length ? alerts.map(item => (
              <View key={item.id} style={[styles.alert, { borderColor: colors.border }]}>
                <Text style={[TYPE.label, { color: colors.primary }]}>{t(item.title)}</Text>
                <Text style={[TYPE.body, { color: colors.textSecondary }]}>{t(item.description)}</Text>
              </View>
            )) : <Text style={[TYPE.body, { color: colors.textMuted }]}>{t('No alerts yet')}</Text>}
          </ScrollView>
          {changing && <PlantLoader color={colors.primary} />}
          {error && <Text accessibilityRole="alert" style={{ color: colors.error }}>{t('Failed to update profile')}</Text>}
        </View>
      </View>
    </Modal>
  )
}

export default function AppShell({ navigation, route, children }) {
  const { width, fontScale } = useWindowDimensions()
  const desktop = width >= 900
  const inset = useSafeAreaInsets()
  const { dark, colors, setDarkMode } = useTheme()
  const { language, t } = useLanguage()
  const { farmer } = useAuth()
  const [menu, setMenu] = useState(null)
  const [alerts, setAlerts] = useState([])
  const [seen, setSeen] = useState('')
  const fingerprint = alerts.map(a => a.title + a.description).join('|')
  const current = getFocusedRouteNameFromRoute(route) ?? 'Home'
  const initials = farmer?.name?.trim().split(/\s+/).slice(0, 2).map(s => s[0]).join('').toUpperCase()
  const navigate = name => tools.includes(name)
    ? navigation.navigate(name)
    : navigation.navigate('Main', { screen: name })

  const link = name => {
    const active = current === name
    const scan = !desktop && name === 'Predict'
    const color = active ? colors.primary : colors.textSecondary
    const title = !desktop && name === 'Home' ? 'Home' : scan ? 'Scan' : labels[name]
    return (
      <Pressable key={name} accessibilityRole="tab" accessibilityState={{ selected: active }}
        accessibilityLabel={t(labels[name])} onPress={() => navigate(name)}
        style={({ hovered, pressed }) => [
          desktop ? styles.sideLink : styles.bottomLink,
          (pressed || hovered || (active && desktop)) && { backgroundColor: colors.surface },
        ]}>
        <View style={scan ? styles.scan : !desktop && active ? [styles.selected, { backgroundColor: colors.surface }] : null}>
          <Icon name={name === 'Farms' ? 'sprout' : name} color={scan ? 'white' : color} size={desktop ? 21 : 22} />
        </View>
        <Text style={[desktop ? TYPE.label : styles.tabText, { color, fontWeight: active ? '700' : '500' }]}>{t(title)}</Text>
      </Pressable>
    )
  }
  return (
    <Alerts.Provider value={setAlerts}>
      <View style={[styles.grow, { backgroundColor: colors.backgroundWhite, paddingTop: inset.top,
        paddingLeft: inset.left, paddingRight: inset.right, paddingBottom: inset.bottom }]}>
        <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} backgroundColor={colors.backgroundWhite} />
        <View style={styles.layout}>
          {desktop && (
            <View style={[styles.sidebar, { borderColor: colors.borderLight }]}>
              <View style={styles.brandRow}><Brand /></View>
              <ScrollView>
                {[['Navigation', main], ['Farm tools', tools]].map(([title, items]) => (
                  <View key={title} style={styles.group}>
                    <Text style={[styles.category, { color: colors.textMuted }]}>{t(title)}</Text>
                    {items.map(link)}
                  </View>
                ))}
              </ScrollView>
            </View>
          )}
          <View style={styles.grow}>
            <View style={[styles.header, { borderColor: colors.borderLight, minHeight: desktop ? 72 : 62, paddingHorizontal: desktop ? SPACE.xxl : SPACE.sm }]}>
              <View style={styles.grow}>
                {desktop ? <Text style={[TYPE.heading, { color: colors.textPrimary }]}>{t(labels[current])}</Text>
                  : <Brand compact={width < 370 * fontScale} />}
              </View>
              <Control label={t('Language')} onPress={() => setMenu('Language')}>
                <Icon name="globe" color={colors.textSecondary} size={20} />
                {width > 540 && <>
                  <Text style={[TYPE.label, { color: colors.textPrimary }]}>{LANGUAGES.find(l => l.value === language)?.label}</Text>
                  <Icon name="down" color={colors.textSecondary} size={14} />
                </>}
              </Control>
              <Control label={t(dark ? 'Light Mode' : 'Dark Mode')} onPress={() => setDarkMode(!dark)}>
                <Icon name={dark ? 'sun' : 'moon'} color={colors.textSecondary} />
              </Control>
              <Control label={t('Alerts')} onPress={() => { setSeen(fingerprint); setMenu('Alerts') }}>
                <Icon name="bell" color={colors.textSecondary} />
                {!!alerts.length && seen !== fingerprint && <View style={[styles.dot, { borderColor: colors.backgroundWhite }]} />}
              </Control>
              <Control label={t('Profile')} onPress={() => navigate('Profile')}>
                <View style={[styles.avatar, { backgroundColor: colors.surface }]}>
                  {initials ? <Text style={[TYPE.label, { color: colors.primary }]}>{initials}</Text> : <Icon name="Profile" color={colors.primary} />}
                </View>
              </Control>
            </View>
            <View style={[styles.grow, { backgroundColor: colors.background }]}>{children}</View>
            {!desktop && <View style={[styles.footer, { borderColor: colors.borderLight }]}>{mobile.map(link)}</View>}
          </View>
        </View>
        {menu && <Menu inset={inset.top} menu={menu} alerts={alerts} close={() => setMenu(null)} />}
      </View>
    </Alerts.Provider>
  )
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  layout: { flex: 1, flexDirection: 'row' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sidebar: { width: 226, paddingHorizontal: SPACE.lg, borderRightWidth: 1 },
  logo: { backgroundColor: COLORS.primary, borderRadius: 11, width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  brand: { fontWeight: '800', fontSize: 20, letterSpacing: -0.6 },
  brandRow: { minHeight: 72, justifyContent: 'center', paddingLeft: 10 },
  group: { marginTop: 24, gap: 5 },
  category: { ...TYPE.caption, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', marginLeft: 14, marginBottom: 8 },
  sideLink: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, minHeight: 48, borderRadius: 12, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, borderBottomWidth: 1 },
  control: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 6, minWidth: 44, minHeight: 44, borderRadius: 14 },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', right: 9, top: 9, width: 10, height: 10, borderWidth: 2, borderRadius: 5, backgroundColor: '#DD632D' },
  footer: { flexDirection: 'row', alignItems: 'stretch', borderTopWidth: 1, paddingVertical: 6 },
  bottomLink: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, borderRadius: 12 },
  selected: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 3 },
  scan: { backgroundColor: COLORS.primary, borderRadius: 13, padding: 7, paddingHorizontal: 11 },
  tabText: { fontSize: 11, lineHeight: 16, textAlign: 'center' },
  scrim: { flex: 1, padding: 12, alignItems: 'flex-end' },
  sheet: { width: '100%', maxWidth: 360, maxHeight: '90%', padding: SPACE.lg, gap: 12, borderRadius: 20 },
  option: { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 12 },
  alert: { paddingVertical: 12, gap: 5, borderTopWidth: 1 },
})
