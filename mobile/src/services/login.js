export function indianMobile(value) {
  const digits = value.replace(/\D/g, '')
  if (/^(91|0)[6-9]\d{9}$/.test(digits)) return digits.slice(-10)
  return digits
}

export function validPassword(value) {
  return Array.from(value.trim()).length >= 12 && Array.from(value).length <= 128
}
