import { useEffect, useState, useMemo } from 'react'
import { AppState } from 'react-native'
import { withNewsText } from './news'
import { farmingNews } from '../../services/api'
import * as Location from 'expo-location'
import { usePublishAlerts } from '../../navigation/AppShell'
import { useLanguage } from '../../context/LanguageContext'
import { hasDecline, recentReadings } from '../farms/alerts'
import { advisories, devicePoint, selectedPoint, forecast } from './data'

// Requests are independent so a slow news feed cannot block weather or navigation.
function useResource(load) {
  const [request, setRequest] = useState(0)
  const [result, setResult] = useState({ loading: true })
  useEffect(() => {
    const controller = new AbortController()
    let active = true
    const timer = setTimeout(() => controller.abort(), 15000)
    setResult({ loading: true })
    load(controller.signal).then(data => {
      if (active) setResult({ data, loading: false, load })
    }).catch(() => {
      if (active) setResult({ loading: false, failed: true, load })
    }).finally(() => clearTimeout(timer))
    return () => {
      active = false
      clearTimeout(timer)
      controller.abort()
    }
  }, [load, request])
  return { ...(result.load === load ? result : { loading: true }), retry: () => setRequest(n => n + 1) }
}

export default function useDashboard(farm, date, fieldKey, farmId, hour) {
  const { language } = useLanguage()
  const publish = usePublishAlerts()
  const [attempt, retry] = useState(0)
  const [position, setPosition] = useState(null)
  const [lon, lat] = Array.isArray(farm?.location?.coordinates) ? farm.location.coordinates : []
  const saved = useMemo(() => selectedPoint(farmId, lon, lat), [farmId, lon, lat])
  const lookup = useMemo(() => ({ fieldKey, attempt }), [fieldKey, attempt, farmId, hour])
  useEffect(() => {
    if (farmId) return
    let active = true
    devicePoint(Location, attempt > 0).then(result => {
      if (active) setPosition({ ...result, lookup })
    }).catch(() => {
      if (active) setPosition({ failed: true, lookup })
    })
    return () => { active = false }
  }, [lookup, farmId, attempt])
  useEffect(() => {
    if (farmId || !position?.blocked) return
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') retry(n => n + 1)
    })
    return () => listener.remove()
  }, [farmId, position])
  const device = position?.lookup === lookup ? position : null
  const point = farmId ? saved : device?.point
  const weather = useResource(useMemo(() => signal => point ? forecast(point, signal) : Promise.resolve(null),
    [point, fieldKey, date, hour]))
  const stories = useResource(useMemo(() => signal => farmingNews(null, farmId, signal),
    [farmId, fieldKey, date, hour, lon, lat, farm?.crop_type]))
  const text = useResource(useMemo(() => signal =>
    stories.data?.some(story => story.language !== language)
      ? farmingNews(language, farmId, signal)
      : Promise.resolve(null), [stories.data, language, farmId]))
  const news = {
    ...stories,
    translating: text.loading,
    data: withNewsText(stories.data, text.data, language),
  }
  const alerts = useMemo(() => advisories(saved ? weather.data : null), [weather.data, saved])
  useEffect(() => {
    const readings = recentReadings(farm?.readings || [])
    const decline = farmId && farm?.alerts && hasDecline(readings)
    publish(decline ? [{
      id: 'ndvi-' + fieldKey,
      title: farm.name + ' · NDVI ' + readings[0].date,
      description: 'Vegetation declined. Inspect the field.',
    }, ...alerts] : alerts)
  }, [alerts, publish, farm, date, fieldKey, farmId])

  return {
    weather, news, alerts, point, farmName: farmId && farm?.name,
    locate: () => retry(n => n + 1), locating: !farmId && !device,
    denied: device?.denied, blocked: device?.blocked, canLocate: !farmId,
  }
}
