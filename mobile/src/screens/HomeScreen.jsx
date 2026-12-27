import FieldLandscape from '../components/FieldLandscape'
import PlantLoader from '../components/PlantLoader'
import React, { useEffect, useState } from 'react'
import {
  Image, Linking, Pressable, RefreshControl, ScrollView,
  StyleSheet, Text, View, useWindowDimensions,
} from 'react-native'
import { useLanguage } from '../context/LanguageContext'
import { useTheme } from '../context/ThemeContext'
import { getMe } from '../services/api'
import { useAuth } from '../context/AuthContext'
import Icon from '../components/Icon'
import { StatusPanel } from '../components/LoadingOverlay'
import { TYPE, SPACE } from '../constants/theme'
import SatelliteSummary from './dashboard/SatelliteSummary'
import useDashboard from './dashboard/useDashboard'
import WeatherCard from './dashboard/WeatherCard'
import FieldChecks from './dashboard/FieldChecks'
import { FarmSummary, CropCheck } from './dashboard/FarmSummary'

const shortcuts = [['Chat', 'AI Assistant'], ['Market', 'Market'], ['Community', 'Community']]

const NewsPhoto = React.memo(function NewsPhoto({ uri, wide }) {
  const { t } = useLanguage()
  const [failed, setFailed] = useState(false)
  const style = wide ? s.photo : s.thumb
  const source = React.useMemo(() => ({ uri }), [uri])
  if (uri && !failed) return <Image source={source} style={style} onError={() => setFailed(true)} />
  return (
    <View style={[style, s.placeholder]}>
      <FieldLandscape thumbnail />
      <Text style={s.credit}>{t('Illustration')}</Text>
    </View>
  )
})

function News({ news, wide }) {
  const { colors } = useTheme()
  const { t, notify, language, locale } = useLanguage()
  const [expanded, setExpanded] = useState(false)
  const limit = wide ? 3 : 2
  return (
    <View style={s.news}>
      <View style={s.row}>
        <Text style={[TYPE.heading, s.grow, { color: colors.textPrimary }]}>{t('Farming News')}</Text>
        {!!news.data?.length && news.translating && <PlantLoader size={22} color={colors.primary} />}
        {news.data?.length > limit && (
          <Pressable accessibilityRole="button" accessibilityState={{ expanded }} style={s.link}
            onPress={() => setExpanded(value => !value)}>
            <Text style={[TYPE.label, { color: colors.primary }]}>{t(expanded ? 'Show less' : 'View all')}</Text>
          </Pressable>
        )}
      </View>
      {news.loading ? <PlantLoader size={36} color={colors.primary} /> : !news.data?.length ?
        <StatusPanel message={t('News is unavailable right now.')} onRetry={news.retry} /> :
        <View style={[s.newsGrid, wide && s.horizontal]}>
          {news.data.slice(0, expanded ? undefined : limit).map(item => (
            <Pressable key={item.link} accessibilityRole="link"
              onPress={() => Linking.openURL(item.link).catch(() => notify('Error', 'News is unavailable right now.'))}
              style={({ pressed }) => [s.article, wide ? s.articleWide : s.horizontal,
                { backgroundColor: colors.backgroundCard, borderColor: colors.borderLight, opacity: pressed ? 0.75 : 1 }]}>
              <NewsPhoto key={item.image || item.link} uri={item.image} wide={wide} />
              <View style={s.articleText}>
                <View style={s.row}>
                  <Text numberOfLines={1} style={[TYPE.caption, s.grow, { color: colors.primary }]}>{item.source}</Text>
                  <Icon name="external" color={colors.textMuted} size={15} />
                </View>
                <Text numberOfLines={3} style={[TYPE.label, { color: colors.textPrimary }]}>{item.title}</Text>
                {!!item.description && <Text numberOfLines={2} style={[TYPE.body, { color: colors.textSecondary }]}>{item.description}</Text>}
                <Text style={[TYPE.caption, { color: colors.textMuted }]}>
                  {new Date(item.published).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })}
                  {' · ' + t(item.match)}
                  {item.language !== language && ' · ' + t('Original text')}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>}
    </View>
  )
}

export default function HomeScreen({ navigation }) {
  const { t, locale, notify } = useLanguage()
  const { colors } = useTheme()
  const { width, fontScale } = useWindowDimensions()
  const { farmer, updateFarmer } = useAuth()
  const [now, setNow] = useState(() => new Date())
  const [refreshing, setRefreshing] = useState(false)
  const first = farmer?.name?.trim().split(/\s+/)[0] || t('Farmer')
  const wide = (width >= 900 ? width - 226 : width) >= 736 * fontScale
  const date = now.toDateString()
  const fieldKey = farmer.active_farm_id ? farmer.id + ':' + farmer.active_farm_id : farmer.id
  const farm = farmer.active_farm_id ? farmer.farm : null
  const dashboard = useDashboard(farm, date, fieldKey, farmer.active_farm_id, now.getHours())
  const { news, weather, alerts } = dashboard
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    if (!news.loading && !weather.loading) setRefreshing(false)
  }, [news.loading, weather.loading])

  const refresh = async () => {
    setRefreshing(true)
    try {
      const profile = await getMe()
      if (!profile?.id) throw Error()
      updateFarmer(profile)
    } catch {
      notify('Error', 'Request failed. Try again.')
    }
    setNow(new Date())
    if (dashboard.canLocate) dashboard.locate()
    else weather.retry()
    news.retry()
  }
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} showsVerticalScrollIndicator={false}
      contentContainerStyle={[s.content, wide && s.desktop]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}>
      <View style={s.row}>
        <View style={s.grow}>
          <Text accessibilityRole="header" style={[TYPE.title, { color: colors.textPrimary }]}>{t('Namaste')}, {first}</Text>
          <Text style={[TYPE.body, { color: colors.textMuted }]}>
            {now.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Refresh')} disabled={refreshing}
          onPress={refresh} style={[s.refresh, { backgroundColor: colors.backgroundCard, borderColor: colors.border }]}>
          {refreshing ? <PlantLoader color={colors.primary} /> : <Icon name="refresh" color={colors.primary} size={20} />}
          {wide && <Text style={[TYPE.label, { color: colors.primary }]}>{t('Refresh')}</Text>}
        </Pressable>
      </View>

      <View style={[s.grid, wide && s.horizontal]}>
        <View style={wide && s.left}>
          <FarmSummary choose={() => navigation.navigate('Farms')} farm={farm} wide={wide} edit={() => farmer.active_farm_id ? navigation.navigate('Profile', { editFarm: true }) : navigation.navigate('Farms')} />
        </View>
        <View style={wide && s.right}><SatelliteSummary farm={farm} now={now}
          open={() => navigation.navigate('Farms', { focusId: farmer.active_farm_id })} /></View>
      </View>
      <View style={[s.grid, wide && s.horizontal]}>
        <View style={wide && s.left}>
          <FieldChecks key={fieldKey + date} date={date} owner={fieldKey} alerts={alerts} />
        </View>
        <View style={wide && s.right}><WeatherCard dashboard={dashboard} mapFarm={() => navigation.navigate('Farms', { focusId: farmer.active_farm_id })} /></View>
      </View>

      <View style={[s.grid, wide && s.horizontal]}>
        <View style={wide && s.left}><CropCheck navigation={navigation} /></View>
        <View style={wide ? [s.right, s.actions] : s.row}>
        {shortcuts.map(([screen, label]) => (
          <Pressable key={screen} accessibilityRole="button" onPress={() => navigation.navigate(screen)}
            style={({ hovered, pressed }) => [s.shortcut, wide && s.horizontal, { borderColor: colors.borderLight,
              backgroundColor: hovered || pressed ? colors.surface : colors.backgroundCard }]}>
            <Icon name={screen} color={colors.primary} size={21} />
            <Text style={[TYPE.label, s.center, { color: colors.textPrimary }]}>{t(label)}</Text>
            {wide && <Icon name="arrow" color={colors.textMuted} size={16} />}
          </Pressable>
        ))}
      </View>
      </View>
      <News news={news} wide={wide} />
    </ScrollView>
  )
}

const s = StyleSheet.create({
  content: { width: '100%', maxWidth: 1330, alignSelf: 'center', padding: SPACE.lg, gap: SPACE.lg, paddingBottom: 40 },
  desktop: { padding: 28, gap: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grow: { flex: 1 },
  refresh: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, minHeight: 44, gap: 8,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  actions: { gap: 8 },
  grid: { gap: 16 },
  horizontal: { flexDirection: 'row' },
  left: { flex: 1.22, minWidth: 0 },
  right: { flex: 1, minWidth: 0 },
  shortcut: { flex: 1, gap: 8, paddingVertical: 15, paddingHorizontal: 5, alignItems: 'center',
    borderRadius: 15, borderWidth: 1, alignSelf: 'stretch', justifyContent: 'center' },
  center: { textAlign: 'center', flexShrink: 1 },
  news: { gap: 10 },
  link: { minHeight: 44, justifyContent: 'center' },
  newsGrid: { gap: 12, flexWrap: 'wrap' },
  article: { overflow: 'hidden', borderRadius: 16, borderWidth: 1 },
  articleWide: { flexBasis: '31%', flexGrow: 1, maxWidth: '33%' },
  articleText: { flex: 1, padding: 14, gap: 6 },
  placeholder: { backgroundColor: '#CEE9E5', justifyContent: 'flex-end', overflow: 'hidden' },
  credit: { alignSelf: 'flex-start', backgroundColor: '#123E32', color: '#fff', fontSize: 11, padding: 4 },
  photo: { width: '100%', height: 115 },
  thumb: { width: 86, minHeight: 96 },
})
