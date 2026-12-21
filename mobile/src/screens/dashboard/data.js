// Farm points follow GeoJSON longitude, latitude order.
export function farmPoint(coordinates) {
  const [longitude, latitude] = Array.isArray(coordinates) ? coordinates : []
  if (Number.isFinite(latitude) && Math.abs(latitude) <= 90 &&
      Number.isFinite(longitude) && Math.abs(longitude) <= 180) {
    return { latitude, longitude, source: 'My Farm' }
  }
  return null
}

export const defaultPoint = { latitude: 18.5204, longitude: 73.8567, source: 'Default location: Pune' }

export function weatherCondition(code) {
  if (code === 0) return ['sun', 'Clear Sky']
  if (code === 1 || code === 2) return ['cloud', 'Partly Cloudy']
  if (code === 3) return ['cloud', 'Overcast']
  if (code === 45 || code === 48) return ['cloud', 'Fog']
  if (code >= 95) return ['storm', 'Thunderstorms']
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return ['cloud', 'Snow']
  if (code >= 51) return ['rain', 'Raining']
  return ['cloud', 'Weather']
}

export function observations(data, source) {
  const { current, daily } = data
  if (!Number.isFinite(current?.temperature_2m) || !daily?.time?.length) throw new Error('Forecast missing')
  const days = daily.time.map((date, i) => ({
    date, code: daily.weather_code?.[i],
    high: daily.temperature_2m_max?.[i], low: daily.temperature_2m_min?.[i],
    rain: daily.precipitation_probability_max?.[i],
  }))
  return { source, days, temperature: current.temperature_2m, humidity: current.relative_humidity_2m,
    code: current.weather_code, time: current.time }
}

export function advisories(weather) {
  if (!weather || weather.source === defaultPoint.source) return []
  const list = []
  if (weather.days[0].rain >= 50) {
    list.push({ id: 'rain', title: 'Rain Chance', description: 'Rain is likely. Check field drainage.' })
  } else if (weather.temperature > 32) {
    list.push({ id: 'heat', title: 'Moisture Preservation', description: 'High temperatures today. Check soil moisture.' })
  }
  if (weather.humidity > 75 && weather.temperature >= 22 && weather.temperature <= 32) {
    list.push({ id: 'humidity', title: 'Humidity', description: 'Inspect leaves for signs of fungus.' })
  }
  return list
}

export async function forecast({ latitude, longitude, source }, signal) {
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + latitude.toFixed(3) +
    '&longitude=' + longitude.toFixed(3) + '&timezone=auto&forecast_days=5' +
    '&current=temperature_2m,relative_humidity_2m,weather_code' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error('Weather update failed')
  return observations(await response.json(), source)
}

export async function articles(language, locale, signal) {
  const topic = language === 'marathi' ? 'शेती' : 'खेती'
  const feed = language === 'english'
    ? 'https://www.thehindu.com/sci-tech/agriculture/feeder/default.rss'
    : 'https://news.google.com/rss/search?q=' + encodeURIComponent(topic) + '&hl=' + locale + '&gl=IN&ceid=IN:' + locale.slice(0, 2)
  const response = await fetch('https://api.rss2json.com/v1/api.json?rss_url=' + encodeURIComponent(feed), { signal })
  if (!response.ok) throw new Error('News unavailable')
  const { items } = await response.json()
  return (Array.isArray(items) ? items : []).filter(item => item.title && /^https:\/\//i.test(item.link)).slice(0, 6).map(item => {
    const image = item.enclosure?.link || item.thumbnail
    const parts = item.title.split(' - ')
    const source = language === 'english' ? 'The Hindu' : parts.length > 1 ? parts.pop() : 'Google News'
    return { source, title: parts.join(' - '), link: item.link, image: /^https:\/\//i.test(image) ? image : null }
  })
}
