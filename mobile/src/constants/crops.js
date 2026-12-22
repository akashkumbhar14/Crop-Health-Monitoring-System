export const CROPS = ['Sugarcane', 'Wheat', 'Rice', 'Tomato', 'Cotton', 'Soybean']
export function cropLabel(value) {
  const name = value?.trim()
  const key = name?.toLowerCase().replace(/[\s-]+/g, '')
  if (['ऊस', 'गन्ना'].includes(key)) return 'Sugarcane'
  return CROPS.find(crop => crop.toLowerCase() === key) || name
}
