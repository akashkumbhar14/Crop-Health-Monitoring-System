export function apiBaseUrl(configured, platform) {
  const host = platform === 'android' ? '10.0.2.2' : 'localhost'
  return (configured?.trim() || `http://${host}:8000`).replace(/\/+$/, '')
}
