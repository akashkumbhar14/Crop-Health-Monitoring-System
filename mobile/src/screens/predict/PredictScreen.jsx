import { useAuth } from '../../context/AuthContext'
import { useScan } from '../../context/ScanContext'
import { useLanguage } from '../../context/LanguageContext'
import { useTheme } from '../../context/ThemeContext'
import { useThemedStyles } from '../../context/ThemeContext'
import React, { useState } from 'react'
import {
  View, Text, StyleSheet, ScrollView, Image,
  TouchableOpacity, Alert, StatusBar, Platform,
  TextInput, ActivityIndicator
} from 'react-native'
import Button from '../../components/Button'
import { predictDisease, fetchPage } from '../../services/api'
import { launchImageLibrary, launchCamera } from '../../services/imagePicker'

const PLANTS = [
  { label: 'Sugarcane', value: 'sugarcane', icon: '🌿' },
  { label: 'Tomato', value: null, icon: '🍅' },
  { label: 'Wheat', value: null, icon: '🌾' },
]

const LANGUAGES = [
  { label: 'EN', value: 'english' },
  { label: 'मराठी', value: 'marathi' },
  { label: 'हिंदी', value: 'hindi' },
]

export default function PredictScreen({ navigation }) {
  const { farmer } = useAuth()
  return <FieldScan key={farmer.active_farm_id || 'original'} farmer={farmer} navigation={navigation} />
}

function FieldScan({ farmer, navigation }) {
  const { setLatest } = useScan()
  const { language: preferred } = useLanguage()
  const [language, setLanguage] = useState(preferred)
  const { t, notify } = useLanguage(language)
  const styles = useThemedStyles(baseStyles)
  const { dark } = useTheme()
  const [image, setImage] = useState(null)
  const [plant, setPlant] = useState('sugarcane')

  const [history, setHistory] = useState(null)
  const [reading, setReading] = useState(false)

  async function loadHistory(activeOnly, after = null) {
    setReading(true)
    try {
      const page = await fetchPage('predictions/history', after, { active_only: activeOnly })
      setHistory({ activeOnly, next: page.next, items: after ? history.items.concat(page.items) : page.items })
    } catch {
      notify('Error', 'Request failed. Try again.')
    } finally {
      setReading(false)
    }
  }
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)

  const choosePhoto = (launch, failureMessage) => {
    launch({ mediaType: 'photo', quality: 0.8 }, (res) => {
      if (res.didCancel) return
      const photo = res.assets?.[0]
      if (res.errorCode || !photo?.uri) return notify('Error', failureMessage)
      setImage(photo)
    })
  }

  const takePhoto = () => choosePhoto(launchCamera, 'Camera unavailable. Try Gallery.')
  const pickFromGallery = () => choosePhoto(launchImageLibrary, 'Could not open the photo. Try another image.')

  const handleAnalyze = async () => {
    if (!image) {
      notify('No Image', 'Please select or take a photo of your crop')
      return
    }
    setLoading(true)
    try {
      const res = await predictDisease(image.uri, plant, query || 'Analyze this crop image', language, image.file, farmer.active_farm_id)
      if (res.success === true) {
        setHistory(null)
        const report = { result: res, imageUri: image.uri, language }
        if (res.disease?.name) setLatest({ report, at: Date.now() })
        navigation.navigate('Result', report)
      } else if (res.reason === 'uncertain') {
        notify('Inconclusive scan', [
          t(res.message),
          t('Model score') + ' ' + (res.confidence * 100).toFixed(1) + '% / ' + t('Required') + ' ' + (res.threshold * 100).toFixed(1) + '%',
          t('Only healthy sugarcane, red rot and red rust are supported. Ask an expert if symptoms persist.'),
        ].join('\n'))
      } else {
        notify('Analysis Failed', res.message || (typeof res.detail === 'string'
          ? res.detail : 'Please try again with a clearer image'))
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
      <View style={[styles.header, { paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}
          accessibilityRole="button" accessibilityLabel={t('Go back')}>
          <Text style={styles.backIcon}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>AgroAssist</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Title + Language */}
        <View style={styles.titleRow}>
          <View style={styles.titleLeft}>
            <Text style={styles.pageTitle}>{t('Crop disease detection')}</Text>
          </View>
          <View style={styles.langRow}>
            {LANGUAGES.map((l, i) => (
              <TouchableOpacity
                key={i}
                onPress={() => setLanguage(l.value)}
                style={[styles.langBtn, language === l.value && styles.langBtnActive]}
              >
                <Text style={[styles.langText, language === l.value && styles.langTextActive]}>
                  {l.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Upload Box */}
        <View style={styles.uploadBox}>
          {image ? (
            <Image source={{ uri: image.uri }} style={styles.uploadedImage} />
          ) : (
            <View style={styles.uploadPlaceholder}>
              <View style={styles.uploadIconCircle}>
                <Text style={styles.uploadIconEmoji}>🌿</Text>
              </View>
              <Text style={styles.uploadTitle}>{t("Upload Leaf Photo")}</Text>
              <Text style={styles.uploadSubtitle}>
                {t('Use good lighting and focus on the affected area.')}
              </Text>
            </View>
          )}
        </View>

        {/* Camera / Gallery */}
        <View style={styles.actionRow}>
          <TouchableOpacity style={styles.cameraBtn} onPress={takePhoto}>
            <Text style={styles.cameraBtnIcon}>📷</Text>
            <Text style={styles.cameraBtnText}>{t("Camera")}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.galleryBtn} onPress={pickFromGallery}>
            <Text style={styles.galleryBtnIcon}>🖼</Text>
            <Text style={styles.galleryBtnText}>{t("Gallery")}</Text>
          </TouchableOpacity>
          {image && (
            <TouchableOpacity style={styles.clearBtn} onPress={() => setImage(null)}>
              <Text style={styles.galleryBtnIcon}>🗑</Text>
              <Text style={styles.galleryBtnText}>{t("Clear")}</Text>
            </TouchableOpacity>
          )}
        </View>

        {farmer.active_farm_id && <Text style={styles.sectionLabel}>{t('Active farm')} · {farmer.farm.name}</Text>}
        {/* Crop Type */}
        <Text style={styles.sectionLabel}>{t("Identify Crop Type")}</Text>
        <View style={styles.cropRow}>
          {PLANTS.map((p, i) => (
            <TouchableOpacity
              key={i}
              onPress={() => p.value && setPlant(p.value)}
              disabled={!p.value}
              style={[
                styles.cropBtn,
                plant === p.value && styles.cropBtnActive,
                !p.value && styles.cropBtnDisabled,
              ]}
            >
              <Text style={styles.cropBtnIcon}>{p.icon}</Text>
              <Text style={[styles.cropBtnText, plant === p.value && styles.cropBtnTextActive]}>
                {t(p.label)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Symptoms */}
        <Text style={styles.sectionLabel}>{t("Describe crop symptoms... (Optional)")}</Text>
        <View style={styles.textAreaWrap}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t("e.g., Yellowing edges on lower leaves, small brown spots spreading quickly.")}
            placeholderTextColor="#A5C8A5"
            multiline
            numberOfLines={4}
            style={styles.textArea}
            textAlignVertical="top"
          />
        </View>

        {/* Analyze Button */}
        <TouchableOpacity
          onPress={handleAnalyze}
          disabled={loading}
          style={[styles.analyzeBtn, loading && styles.analyzeBtnDisabled]}
          activeOpacity={0.85}
        >
          {loading ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <>
              <Text style={styles.analyzeBtnIcon}>🔬</Text>
              <Text style={styles.analyzeBtnText}>{t("Analyze Crop")}</Text>
            </>
          )}
        </TouchableOpacity>

        {farmer.active_farm_id && <Button title={farmer.farm.name + ' · ' + t('Scan history')}
          disabled={reading} onPress={() => loadHistory(true)} />}
        <Button title={t('All scans')} variant="outline" disabled={reading} onPress={() => loadHistory(false)} />
        {history?.items.length === 0 && <Text style={styles.sectionLabel}>{t('No saved scans.')}</Text>}
        {history?.items.map(item => <Button key={item.id} variant="outline"
          style={{ marginTop: 8 }}
          title={item.detected_at.slice(0, 10) + ' · ' + t(item.result.disease.name) + ' · ' + item.result.disease.confidence}
          onPress={() => navigation.navigate('Result', item)} />)}
        {history?.next && <Button title={t('Load more')} loading={reading}
          onPress={() => loadHistory(history.activeOnly, history.next)} />}
      </ScrollView>
    </View>
  )
}

const baseStyles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#EFF6EE',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 10,
    backgroundColor: '#EFF6EE',
  },
  backBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: '#D0E8CC',
  },
  backIcon: { fontSize: 18, color: '#1A3A1A', fontWeight: '600' },
  headerTitle: { fontSize: 17, fontWeight: '700', color: '#1A3A1A' },
  notifBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: '#D0E8CC',
  },
  notifIcon: { fontSize: 16 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 18, paddingBottom: 40 },

  // Title Row
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 18,
    marginTop: 4,
  },
  titleLeft: { flex: 1 },
  pageTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#1A3A1A',
    lineHeight: 30,
  },
  langRow: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 6,
  },
  langBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#D0E8CC',
    backgroundColor: '#fff',
  },
  langBtnActive: {
    backgroundColor: '#2E6B2E',
    borderColor: '#2E6B2E',
  },
  langText: { fontSize: 11, fontWeight: '600', color: '#4A6741' },
  langTextActive: { color: '#fff' },

  // Upload Box
  uploadBox: {
    backgroundColor: '#F0FAF0',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#C8E6C9',
    borderStyle: 'dashed',
    minHeight: 180,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    overflow: 'hidden',
  },
  uploadPlaceholder: {
    alignItems: 'center',
    padding: 24,
  },
  uploadIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#C8E6C9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  uploadIconEmoji: { fontSize: 28 },
  uploadTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1A3A1A',
    marginBottom: 6,
  },
  uploadSubtitle: {
    fontSize: 12,
    color: '#4A6741',
    textAlign: 'center',
    lineHeight: 18,
  },
  uploadedImage: {
    width: '100%',
    height: 200,
    resizeMode: 'cover',
  },

  // Action Buttons
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  cameraBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#2E6B2E',
    borderRadius: 12,
    paddingVertical: 12,
  },
  cameraBtnIcon: { fontSize: 16 },
  cameraBtnText: { fontSize: 13, fontWeight: '600', color: '#fff' },
  galleryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#D0E8CC',
  },
  clearBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFEBEE',
    borderRadius: 12,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#FFCDD2',
  },
  galleryBtnIcon: { fontSize: 16 },
  galleryBtnText: { fontSize: 13, fontWeight: '600', color: '#1A3A1A' },

  // Crop Type
  sectionLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1A3A1A',
    marginBottom: 10,
  },
  cropRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 20,
  },
  cropBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#D0E8CC',
    backgroundColor: '#fff',
  },
  cropBtnActive: {
    backgroundColor: '#E8F5E9',
    borderColor: '#2E6B2E',
  },
  cropBtnDisabled: { opacity: 0.4 },
  cropBtnIcon: { fontSize: 14 },
  cropBtnText: { fontSize: 13, fontWeight: '500', color: '#4A6741' },
  cropBtnTextActive: { color: '#2E6B2E', fontWeight: '700' },

  // Text Area
  textAreaWrap: {
    backgroundColor: '#F0FAF0',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D0E8CC',
    marginBottom: 20,
    padding: 12,
  },
  textArea: {
    fontSize: 14,
    color: '#1A3A1A',
    minHeight: 80,
  },

  // Analyze Button
  analyzeBtn: {
    backgroundColor: '#1A3A1A',
    borderRadius: 14,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  analyzeBtnDisabled: { opacity: 0.6 },
  analyzeBtnIcon: { fontSize: 18 },
  analyzeBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#fff',
  },
})
