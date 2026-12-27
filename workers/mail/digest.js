import nodemailer from 'nodemailer'
import { advice } from './field-advice.js'
import { brandedHtml } from './branding.js'
export { brandedHtml } from './branding.js'

const labels = {
  english: ['Daily farm report', 'Vegetation declined. Inspect the field.', 'No significant decline detected.', 'Insufficient data to compare.', 'No usable reading.'],
  punjabi: ['ਰੋਜ਼ਾਨਾ ਖੇਤ ਰਿਪੋਰਟ', 'ਹਰਿਆਲੀ ਘਟੀ ਹੈ। ਖੇਤ ਦੀ ਜਾਂਚ ਕਰੋ।', 'ਕੋਈ ਵੱਡੀ ਗਿਰਾਵਟ ਨਹੀਂ ਮਿਲੀ।', 'ਤੁਲਨਾ ਲਈ ਕਾਫ਼ੀ ਜਾਣਕਾਰੀ ਨਹੀਂ ਹੈ।', 'ਵਰਤਣਯੋਗ ਰਿਕਾਰਡ ਨਹੀਂ ਮਿਲਿਆ।'],
  marathi: ['दररोजचा शेत अहवाल', 'हिरवळ कमी झाली आहे. शेताची पाहणी करा.', 'हिरवळीत मोठी घट दिसली नाही.', 'तुलनेसाठी पुरेशी माहिती नाही.', 'उपयुक्त नोंद उपलब्ध नाही.'],
  hindi: ['खेत की दैनिक रिपोर्ट', 'हरियाली घटी है। खेत की जाँच करें।', 'हरियाली में बड़ी गिरावट नहीं दिखी।', 'तुलना के लिए पर्याप्त जानकारी नहीं है।', 'उपयोगी माप उपलब्ध नहीं है।'],
  kannada: ['ದೈನಂದಿನ ಹೊಲದ ವರದಿ', 'ಹಸಿರು ಕಡಿಮೆಯಾಗಿದೆ. ಹೊಲ ಪರಿಶೀಲಿಸಿ.', 'ಗಮನಾರ್ಹ ಇಳಿಕೆ ಕಂಡುಬಂದಿಲ್ಲ.', 'ಹೋಲಿಕೆಗೆ ಸಾಕಷ್ಟು ಮಾಹಿತಿ ಇಲ್ಲ.', 'ಬಳಸಬಹುದಾದ ಮಾಹಿತಿ ಇಲ್ಲ.'],
  telugu: ['రోజువారీ పొలం నివేదిక', 'పచ్చదనం తగ్గింది. పొలాన్ని పరిశీలించండి.', 'గణనీయమైన తగ్గుదల కనిపించలేదు.', 'పోల్చడానికి తగిన సమాచారం లేదు.', 'ఉపయోగపడే కొలత లేదు.'],
}

export function smtpTransport({ host, port = 587, user, pass }) {
  if (!host || !user || !pass) throw new Error('SMTP configuration missing')
  return nodemailer.createTransport({
    host, port: Number(port), secure: Number(port) === 465, requireTLS: true,
    auth: { user, pass }, connectionTimeout: 15000, socketTimeout: 30000,
    disableFileAccess: true, disableUrlAccess: true,
  })
}

export function formatDigest(data) {
  const { subject, text } = sendDigest({ sendMail: message => message }, { ...data, to: 'preview@example.org' })
  return { subject, text, html: brandedHtml(subject, text) }
}

export function sendDigest(transport, { from, to, language, farms }) {
  if (typeof to !== 'string' || !/^[^\s@,;<>"]+@[^\s@,;<>"]+$/u.test(to)) {
    throw new Error('Expected one verified recipient')
  }
  if (!Array.isArray(farms) || !farms.length) throw new Error('Empty report')
  const subject = (Object.hasOwn(labels, language) ? labels[language] : labels.english)[0]
  const words = Object.hasOwn(advice, language) ? advice[language] : advice.english
  const text = farms.map(({ name, reading, declined, trend }) => {
    const state = !reading ? 'missing' : ['improving', 'declining', 'stable', 'unknown'].includes(trend)
      ? trend : declined === true ? 'declining' : declined === false ? 'stable' : 'unknown'
    const [condition, action] = words[state]
    if (!reading) return `${name}\n${condition}\n${action}`
    const { date, ndvi } = reading
    if (!Number.isFinite(ndvi) || Math.abs(ndvi) > 1 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new Error('Invalid observation')
    }
    return `${name}\n${condition}\n${action}\n\n${words.date} · ${date}\n${words.score} · ${ndvi.toFixed(2)}`
  }).join('\n\n')
  return transport.sendMail({ from, to: { address: to }, subject, text, html: brandedHtml(subject, text) })
}
