import { LANGUAGES, useLanguage } from '../../context/LanguageContext'
import { useTheme } from '../../context/ThemeContext'
import { useThemedStyles } from '../../context/ThemeContext'
import React, { useState, useEffect } from 'react'
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Alert, Switch, Platform, ActivityIndicator,
  RefreshControl, Modal, TextInput, KeyboardAvoidingView
} from 'react-native'
import { useAuth } from '../../context/AuthContext'
import { getMe, clearChatMemory } from '../../services/api'
import { API } from '../../constants/api'

const getToken = async () => {
  if (Platform.OS === 'web') return localStorage.getItem('access_token')
  const AsyncStorage = require('@react-native-async-storage/async-storage').default
  return AsyncStorage.getItem('access_token')
}

const authHeaders = async () => {
  const token = await getToken()
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }
}

const CROPS = ['Sugarcane', 'Wheat', 'Rice', 'Tomato', 'Cotton', 'Soybean']
const cropLabel = value => CROPS.find(crop => crop.toLowerCase() === value?.toLowerCase()) || value
const SOIL_TYPES = ['Black Soil', 'Red Soil', 'Sandy Soil', 'Clay Soil', 'Loamy Soil']

export default function ProfileScreen({ navigation, route }) {
  const { t, notify, language, locale, changeLanguage, changing } = useLanguage()
  const styles = useThemedStyles(baseStyles)
  const { farmer, logout, updateFarmer } = useAuth()
  const [refreshing, setRefreshing] = useState(false)
  const { dark: darkMode, setDarkMode } = useTheme()
  const [editModal, setEditModal] = useState(false)
  const [farmModal, setFarmModal] = useState(false)
  const [saving, setSaving] = useState(false)

  // Edit profile fields
  const [editName, setEditName] = useState('')
  const [editLanguage, setEditLanguage] = useState('english')

  // Farm fields
  const [editCropType, setEditCropType] = useState('')
  const [editAreaAcres, setEditAreaAcres] = useState('')
  const [editSoilType, setEditSoilType] = useState('')
  const [editIrrigation, setEditIrrigation] = useState('')

  const d = farmer
  const avatarLetter = (d?.name || 'F')[0].toUpperCase()

  const openFarm = React.useCallback(() => {
    setEditCropType(cropLabel(farmer?.farm?.crop_type) || '')
    setEditAreaAcres(farmer?.farm?.area_acres?.toString() || '')
    setEditSoilType(farmer?.farm?.soil_type || '')
    setEditIrrigation(farmer?.farm?.irrigation_type || '')
    setFarmModal(true)
  }, [farmer?.farm])

  useEffect(() => {
    if (route.params?.editFarm) {
      navigation.setParams({ editFarm: false })
      openFarm()
    }
  }, [route.params?.editFarm, navigation, openFarm])

  const onRefresh = async () => {
    setRefreshing(true)
    try {
      const data = await getMe()
      if (data?.id) updateFarmer(data)
    } catch {
      notify('Error', 'Network error. Please try again.')
    } finally {
      setRefreshing(false)
    }
  }

  const handleSaveProfile = async () => {
    if (editName.trim().length < 2) {
      notify('Error', 'Name cannot be empty')
      return
    }
    setSaving(true)
    try {
      const headers = await authHeaders()
      const res = await fetch(`${API.ME}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ name: editName.trim(), language: editLanguage }),
      })
      const data = await res.json()
      if (data?.id) {
        updateFarmer(data)
        setEditModal(false)
        notify('Success', 'Profile updated successfully!', undefined, editLanguage)
      } else {
        notify('Error', 'Failed to update profile')
      }
    } catch (e) {
      notify('Error', 'Network error. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const handleSaveFarm = async () => {
    const input = editAreaAcres.trim().replace(/[०-९]/g, digit => String(digit.charCodeAt(0) - 0x966))
    const area = input ? Number(input) : null
    if (input && (!Number.isFinite(area) || area <= 0)) {
      notify('Error', 'Enter a positive farm area.')
      return
    }
    setSaving(true)
    try {
      const headers = await authHeaders()
      const res = await fetch(`${API.UPDATE_FARM}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          farm: {
            crop_type: editCropType,
            area_acres: area,
            soil_type: editSoilType,
            irrigation_type: editIrrigation,
          },
        }),
      })
      const data = await res.json()
      
      if (res.ok && data?.id && data.farm) {
        updateFarmer({ farm: data.farm })
        setFarmModal(false)
        notify('Success', 'Farm details updated!')
      } else {
        notify('Error', 'Failed to update farm details')
      }
    } catch (e) {
      notify('Error', 'Network error. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const handleLogout = () => {
    notify('Log Out', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log Out', style: 'destructive', onPress: logout },
    ])
  }

  const handleClearMemory = async () => {
    notify('Clear Memory', 'This will clear all conversation history.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear', style: 'destructive',
        onPress: async () => {
          try {
            await clearChatMemory()
            notify('Done', 'Conversation memory cleared')
          } catch (e) {
            notify('Error', 'Failed to clear memory')
          }
        }
      },
    ])
  }

  const getLanguageLabel = (lang) => {
    if (lang === 'marathi') return '🇮🇳 मराठी'
    if (lang === 'hindi') return '🇮🇳 हिंदी'
    return '🌐 English'
  }

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#2E6B2E']} />}
      >
        {/* Profile Hero */}
        <View style={styles.profileHero}>
          <View style={styles.avatarWrap}>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarText}>{avatarLetter}</Text>
            </View>
            {d?.is_profile_complete && (
              <View style={styles.verifiedDot}>
                <Text style={styles.verifiedDotText}>✓</Text>
              </View>
            )}
          </View>
          <Text style={styles.farmerName}>{d?.name || t('Farmer')}</Text>
          <Text style={styles.farmerPhone}>{d?.phone || ''}</Text>
          <Text style={styles.farmerLocation}>
            📍 {t(cropLabel(d?.farm?.crop_type) || 'Farmer')} · {t('India')}
          </Text>
          {d?.is_profile_complete && (
            <View style={styles.verifiedBadgePill}>
              <Text style={styles.verifiedBadgeText}>{t("✓ Farmer Verified")}</Text>
            </View>
          )}
          <TouchableOpacity style={styles.editProfileBtn} onPress={() => { setEditName(d?.name || ''); setEditLanguage(language); setEditModal(true) }}>
            <Text style={styles.editProfileBtnText}>{t("✏️  Edit Profile")}</Text>
          </TouchableOpacity>
        </View>

        {/* Farm Details */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>{t("Farm Details")}</Text>
            <TouchableOpacity onPress={openFarm} style={styles.editBtn}>
              <Text style={styles.editBtnText}>{t("✏️ Edit")}</Text>
            </TouchableOpacity>
          </View>
          {[
            { icon: '📐', label: 'Total Farm Size', value: d?.farm?.area_acres ? `${d.farm.area_acres} ${t('acres')}` : 'Not set' },
            { icon: '💧', label: 'Irrigation Type', value: d?.farm?.irrigation_type || 'Not set' },
            { icon: '🌍', label: 'Soil Type', value: d?.farm?.soil_type || 'Not set' },
            { icon: '🌱', label: 'Crop Type', value: cropLabel(d?.farm?.crop_type) || 'Not set' },
          ].map((item, i) => (
            <View key={i} style={styles.farmRow}>
              <View style={styles.farmIconCircle}>
                <Text style={styles.farmIcon}>{item.icon}</Text>
              </View>
              <Text style={styles.farmLabel}>{t(item.label)}</Text>
              <Text style={styles.farmValue}>{t(item.value)}</Text>
            </View>
          ))}
        </View>

        {/* Quick Links */}
        {[
          { icon: '📊', label: 'My Reports', desc: 'View all scan history', onPress: () => navigation.navigate('Predict') },
          { icon: '💬', label: 'Chat History', desc: 'Past AI conversations', onPress: () => navigation.navigate('Chat') },
          { icon: '🧹', label: 'Clear Chat Memory', desc: 'Remove conversation history', onPress: handleClearMemory, danger: true },
        ].map((item, i) => (
          <TouchableOpacity key={i} onPress={item.onPress} style={[styles.quickLink, item.danger && styles.quickLinkDanger]}>
            <View style={[styles.quickLinkIconCircle, item.danger && { backgroundColor: '#FFEBEE' }]}>
              <Text style={styles.quickLinkIconText}>{item.icon}</Text>
            </View>
            <View style={styles.quickLinkInfo}>
              <Text style={[styles.quickLinkLabel, item.danger && { color: '#C62828' }]}>{t(item.label)}</Text>
              <Text style={styles.quickLinkDesc}>{t(item.desc)}</Text>
            </View>
            <Text style={styles.quickLinkArrow}>›</Text>
          </TouchableOpacity>
        ))}

        {/* Settings */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t("Settings")}</Text>
          <View style={styles.settingRow}>
            <View style={styles.settingLeft}>
              <View style={styles.settingIconCircle}>
                <Text style={styles.settingIcon}>🌐</Text>
              </View>
              <View>
                <Text style={styles.settingLabel}>{t("Language")}</Text>
                <Text style={styles.settingDesc}>{getLanguageLabel(language)}</Text>
              </View>
            </View>
            {(saving || changing) && <ActivityIndicator />}
          </View>
          <View style={[styles.langBtnRow, { flexWrap: 'wrap', paddingVertical: 12 }]}>
            {LANGUAGES.map(option => (
              <TouchableOpacity key={option.value}
                accessibilityRole="button" accessibilityState={{ selected: language === option.value }}
                disabled={changing || saving}
                onPress={() => changeLanguage(option.value).catch(() => notify('Error', 'Failed to update profile'))}
                style={[styles.langOptionBtn, language === option.value && styles.langOptionBtnActive]}>
                <Text style={[styles.langOptionText, language === option.value && styles.langOptionTextActive]}>
                  {option.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={[styles.settingRow, { borderBottomWidth: 0 }]}>
            <View style={styles.settingLeft}>
              <View style={styles.settingIconCircle}>
                <Text style={styles.settingIcon}>🌙</Text>
              </View>
              <View>
                <Text style={styles.settingLabel}>{t("Dark Mode")}</Text>
                <Text style={styles.settingDesc}>{t("Use dark appearance")}</Text>
              </View>
            </View>
            <Switch
              value={darkMode}
              onValueChange={setDarkMode}
              trackColor={{ false: '#D0E8CC', true: '#2E6B2E' }}
              thumbColor="#fff"
            />
          </View>
        </View>

        {/* App Info */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t("App Info")}</Text>
          {[
            { icon: '📱', label: 'Version', value: '1.0.0' },
            { icon: '🤖', label: 'AI Model', value: 'DenseNet201' },
            { icon: '📞', label: 'Phone', value: d?.phone || 'N/A' },
            { icon: '📅', label: 'Member Since', value: d?.created_at ? new Date(d.created_at).toLocaleDateString(locale, { year: 'numeric', month: 'short' }) : 'N/A' },
          ].map((item, i) => (
            <View key={i} style={styles.farmRow}>
              <View style={styles.farmIconCircle}>
                <Text style={styles.farmIcon}>{item.icon}</Text>
              </View>
              <Text style={styles.farmLabel}>{t(item.label)}</Text>
              <Text style={styles.farmValue}>{t(item.value)}</Text>
            </View>
          ))}
        </View>

        {/* Logout */}
        <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn}>
          <Text style={styles.logoutIcon}>🚪</Text>
          <Text style={styles.logoutText}>{t("Log Out")}</Text>
        </TouchableOpacity>

        <Text style={styles.footer}>{t("AgroAssist v1.0.0 • Made for Indian Farmers 🇮🇳")}</Text>
      </ScrollView>

      {/* Edit Profile Modal */}
      <Modal visible={editModal} transparent animationType="slide">
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t("Edit Profile")}</Text>
              <TouchableOpacity onPress={() => setEditModal(false)}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.fieldLabel}>{t("Full Name")}</Text>
            <TextInput
              value={editName}
              onChangeText={setEditName}
              placeholder={t("Enter your name")}
              style={styles.fieldInput}
              autoCapitalize="words"
            />

            <Text style={styles.fieldLabel}>{t("Language")}</Text>
            <View style={styles.langBtnRow}>
              {LANGUAGES.map(lang => (
                <TouchableOpacity
                  key={lang.value}
                  onPress={() => editLanguage !== lang.value && setEditLanguage(lang.value)}
                  style={[styles.langOptionBtn, editLanguage === lang.value && styles.langOptionBtnActive]}
                >
                  <Text style={[styles.langOptionText, editLanguage === lang.value && styles.langOptionTextActive]}>
                    {lang.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity
              onPress={handleSaveProfile}
              disabled={saving}
              style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
            >
              {saving
                ? <ActivityIndicator color="#fff" size="small" />
                : <Text style={styles.saveBtnText}>{t("Save Changes")}</Text>
              }
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Edit Farm Modal */}
      <Modal visible={farmModal} onRequestClose={() => setFarmModal(false)} transparent animationType="slide">
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.modalScrollContent}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>{t("Edit Farm Details")}</Text>
                <TouchableOpacity onPress={() => setFarmModal(false)}>
                  <Text style={styles.modalClose}>✕</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.fieldLabel}>{t("Crop Type")}</Text>
              <View style={styles.chipRow}>
                {CROPS.map(crop => (
                  <TouchableOpacity
                    key={t(crop)}
                    onPress={() => setEditCropType(crop)}
                    style={[styles.chip, editCropType === crop && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, editCropType === crop && styles.chipTextActive]}>{t(crop)}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.fieldLabel}>{t("Farm Area (acres)")}</Text>
              <TextInput
                value={editAreaAcres}
                onChangeText={setEditAreaAcres}
                placeholder={t("e.g. 5.5")}
                style={styles.fieldInput}
                keyboardType="numeric"
              />

              <Text style={styles.fieldLabel}>{t("Soil Type")}</Text>
              <View style={styles.chipRow}>
                {SOIL_TYPES.map(soil => (
                  <TouchableOpacity
                    key={t(soil)}
                    onPress={() => setEditSoilType(soil)}
                    style={[styles.chip, editSoilType === soil && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, editSoilType === soil && styles.chipTextActive]}>{t(soil)}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.fieldLabel}>{t("Irrigation Type")}</Text>
              <TextInput
                value={editIrrigation}
                onChangeText={setEditIrrigation}
                placeholder={t("e.g. Drip, Flood, Sprinkler")}
                style={styles.fieldInput}
                autoCapitalize="words"
              />

              <TouchableOpacity
                onPress={handleSaveFarm}
                disabled={saving}
                style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
              >
                {saving
                  ? <ActivityIndicator color="#fff" size="small" />
                  : <Text style={styles.saveBtnText}>{t("Save Farm Details")}</Text>
                }
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  )
}

const baseStyles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#EFF6EE' },

  notifBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  notifIcon: { fontSize: 18 },
  scroll: { flex: 1 },
  content: { paddingBottom: 40 },
  profileHero: {
    backgroundColor: '#1A3A1A', alignItems: 'center',
    paddingBottom: 24, paddingTop: 16,
  },
  avatarWrap: { position: 'relative', marginBottom: 12 },
  avatarCircle: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: '#C8E6C9', alignItems: 'center', justifyContent: 'center',
    borderWidth: 3, borderColor: 'rgba(255,255,255,0.3)',
  },
  avatarText: { fontSize: 36, fontWeight: '700', color: '#1A3A1A' },
  verifiedDot: {
    position: 'absolute', bottom: 0, right: 0,
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: '#76C442', alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: '#1A3A1A',
  },
  verifiedDotText: { fontSize: 10, color: '#fff', fontWeight: '700' },
  farmerName: { fontSize: 20, fontWeight: '700', color: '#fff', marginBottom: 2 },
  farmerPhone: { fontSize: 13, color: 'rgba(255,255,255,0.7)', marginBottom: 4 },
  farmerLocation: { fontSize: 12, color: 'rgba(255,255,255,0.6)', marginBottom: 10 },
  verifiedBadgePill: {
    backgroundColor: 'rgba(118,196,66,0.25)', paddingHorizontal: 12,
    paddingVertical: 5, borderRadius: 20, borderWidth: 1,
    borderColor: '#76C442', marginBottom: 12,
  },
  verifiedBadgeText: { fontSize: 12, color: '#76C442', fontWeight: '600' },
  editProfileBtn: {
    backgroundColor: 'rgba(255,255,255,0.15)', paddingHorizontal: 16,
    paddingVertical: 8, borderRadius: 20, borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  editProfileBtnText: { fontSize: 13, color: '#fff', fontWeight: '600' },
  statsRow: {
    flexDirection: 'row', backgroundColor: '#fff',
    marginHorizontal: 18, borderRadius: 16, padding: 16,
    marginTop: 16, marginBottom: 16, borderWidth: 1, borderColor: '#E8F5E9', elevation: 3,
  },
  statItem: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: 20, fontWeight: '800', color: '#1A3A1A', marginBottom: 4 },
  statLabel: { fontSize: 10, color: '#4A6741', textAlign: 'center', lineHeight: 14 },
  statDivider: { width: 1, backgroundColor: '#E8F5E9', marginHorizontal: 4 },
  section: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16,
    marginHorizontal: 18, marginBottom: 14, borderWidth: 1, borderColor: '#E8F5E9',
  },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#1A3A1A' },
  editBtn: { backgroundColor: '#E8F5E9', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 },
  editBtnText: { fontSize: 12, color: '#2E6B2E', fontWeight: '600' },
  farmRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: '#F0FAF0', gap: 10,
  },
  farmIconCircle: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#E8F5E9', alignItems: 'center', justifyContent: 'center' },
  farmIcon: { fontSize: 14 },
  farmLabel: { flex: 1, fontSize: 13, color: '#4A6741' },
  farmValue: { fontSize: 13, fontWeight: '600', color: '#1A3A1A' },
  quickLink: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff',
    borderRadius: 14, padding: 14, marginHorizontal: 18, marginBottom: 10,
    gap: 12, borderWidth: 1, borderColor: '#E8F5E9',
  },
  quickLinkDanger: { borderColor: '#FFCDD2', backgroundColor: '#FFF8F8' },
  quickLinkIconCircle: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#E8F5E9', alignItems: 'center', justifyContent: 'center' },
  quickLinkIconText: { fontSize: 18 },
  quickLinkInfo: { flex: 1 },
  quickLinkLabel: { fontSize: 14, fontWeight: '600', color: '#1A3A1A' },
  quickLinkDesc: { fontSize: 11, color: '#4A6741', marginTop: 2 },
  quickLinkArrow: { fontSize: 20, color: '#4A6741' },
  settingRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F0FAF0',
  },
  settingLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  settingIconCircle: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#E8F5E9', alignItems: 'center', justifyContent: 'center' },
  settingIcon: { fontSize: 14 },
  settingLabel: { fontSize: 14, fontWeight: '500', color: '#1A3A1A' },
  settingDesc: { fontSize: 11, color: '#4A6741', marginTop: 1 },
  changeBtn: { backgroundColor: '#E8F5E9', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 },
  changeBtnText: { fontSize: 12, color: '#2E6B2E', fontWeight: '600' },
  logoutBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#fff', borderRadius: 14, padding: 14,
    marginHorizontal: 18, marginBottom: 16, gap: 8,
    borderWidth: 1.5, borderColor: '#FFCDD2',
  },
  logoutIcon: { fontSize: 18 },
  logoutText: { fontSize: 15, fontWeight: '700', color: '#C62828' },
  footer: { textAlign: 'center', fontSize: 11, color: '#4A6741', paddingHorizontal: 18, marginBottom: 10 },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalScrollContent: { justifyContent: 'flex-end', flexGrow: 1 },
  modalCard: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 17, fontWeight: '700', color: '#1A3A1A' },
  modalClose: { fontSize: 20, color: '#888' },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: '#4A6741', marginBottom: 8 },
  fieldInput: {
    backgroundColor: '#F0FAF0', borderRadius: 12, padding: 14,
    fontSize: 14, color: '#1A3A1A', borderWidth: 1, borderColor: '#D0E8CC', marginBottom: 16,
  },
  langBtnRow: { flexDirection: 'row', gap: 8, marginBottom: 20 },
  langOptionBtn: {
    flex: 1, paddingVertical: 10, borderRadius: 10,
    borderWidth: 1.5, borderColor: '#D0E8CC', alignItems: 'center', backgroundColor: '#F0FAF0',
  },
  langOptionBtnActive: { backgroundColor: '#2E6B2E', borderColor: '#2E6B2E' },
  langOptionText: { fontSize: 13, fontWeight: '500', color: '#4A6741' },
  langOptionTextActive: { color: '#fff', fontWeight: '700' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  chip: {
    paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20,
    backgroundColor: '#F0FAF0', borderWidth: 1, borderColor: '#D0E8CC',
  },
  chipActive: { backgroundColor: '#2E6B2E', borderColor: '#2E6B2E' },
  chipText: { fontSize: 12, fontWeight: '500', color: '#4A6741' },
  chipTextActive: { color: '#fff', fontWeight: '700' },
  saveBtn: { backgroundColor: '#1A3A1A', borderRadius: 12, paddingVertical: 15, alignItems: 'center' },
  saveBtnDisabled: { opacity: 0.6 },
  saveBtnText: { fontSize: 15, fontWeight: '700', color: '#fff' },
})
