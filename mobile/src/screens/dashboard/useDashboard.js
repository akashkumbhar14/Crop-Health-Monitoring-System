import { useEffect, useState, useMemo } from 'react'
import * as Location from 'expo-location'
import { usePublishAlerts } from '../../navigation/AppShell'
import { useLanguage } from '../../context/LanguageContext'
import { hasDecline, recentReadings } from '../farms/alerts'
import { advisories, articles, farmPoint, forecast } from './data'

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

export default function useDashboard(farm, date, fieldKey) {
  const { language, locale } = useLanguage()
  const publish = usePublishAlerts()
  const [device, setDevice] = useState(null)
  const [locating, setLocating] = useState(false)
  const [denied, setDenied] = useState(false)
  const [lon, lat] = Array.isArray(farm?.location?.coordinates) ? farm.location.coordinates : []
  const saved = useMemo(() => farmPoint([lon, lat]), [lon, lat])
  const point = saved || (device?.fieldKey === fieldKey ? device : null)
  const weather = useResource(useMemo(() => signal => point ? forecast(point, signal) : Promise.resolve(null), [point, date]))
  const news = useResource(useMemo(() => signal => articles(language, locale, signal), [locale, language, date]))
  const alerts = useMemo(() => advisories(saved ? weather.data : null), [weather.data, saved])
  useEffect(() => {
    const readings = recentReadings(farm?.readings || [])
    const decline = farm?.alerts && hasDecline(readings)
    publish(decline ? [{
      id: 'ndvi-' + fieldKey,
      title: farm.name + ' · NDVI ' + readings[0].date,
      description: 'Vegetation declined. Inspect the field.',
    }, ...alerts] : alerts)
  }, [alerts, publish, farm, date, fieldKey])

  async function locate() {
    if (locating) return
    setLocating(true)
    setDenied(false)
    let timeout
    try {
      const permission = await Location.requestForegroundPermissionsAsync()
      if (!permission.granted) throw new Error('Permission denied')
      const position = await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
        new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('Location timeout')), 12000) }),
      ])
      const { longitude, latitude } = position.coords
      setDevice({ fieldKey, longitude, latitude, source: 'Device location' })
    } catch {
      setDenied(true)
    } finally {
      clearTimeout(timeout)
      setLocating(false)
    }
  }
  return { weather, news, alerts, locate, locating, denied, point, canLocate: !saved }
}
