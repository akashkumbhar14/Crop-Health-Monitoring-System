export const CROPS = ['Sugarcane', 'Wheat', 'Rice', 'Tomato', 'Cotton', 'Soybean']
const names = {
  Sugarcane: ['ऊस', 'गन्ना', 'చెరకు', 'ಕಬ್ಬು', 'ਗੰਨਾ'],
  Wheat: ['गहू', 'गेहूँ', 'गेहूं', 'గోధుమ', 'ಗೋಧಿ', 'ਕਣਕ'],
  Rice: ['भात', 'धान', 'వరి', 'ಭತ್ತ', 'ਝੋਨਾ'],
  Tomato: ['टोमॅटो', 'टमाटर', 'టమోటా', 'ಟೊಮೇಟೊ', 'ਟਮਾਟਰ'],
  Cotton: ['कापूस', 'कपास', 'పత్తి', 'ಹತ್ತಿ', 'ਕਪਾਹ'],
  Soybean: ['सोयाबीन', 'సోయాబీన్', 'ಸೋಯಾಬೀನ್', 'ਸੋਯਾਬੀਨ'],
}

export function cropLabel(value) {
  const name = value?.trim()
  const key = name?.toLowerCase().replace(/[\s-]+/g, '')
  return CROPS.find(crop => crop.toLowerCase() === key || names[crop].includes(key)) || name
}
