import { gmailTransport } from './gmail.js'
import { smtpTransport, brandedHtml } from './digest.js'

const messages = {
  punjabi: ['AgroAssist ਲੌਗਇਨ ਕੋਡ', 'ਇਹ ਕੋਡ 5 ਮਿੰਟ ਲਈ ਵੈਧ ਹੈ। ਕਿਸੇ ਨਾਲ ਸਾਂਝਾ ਨਾ ਕਰੋ।'],
  english: ['Your AgroAssist sign-in code', 'Valid for 5 minutes. Never share this code.'],
  marathi: ['AgroAssist प्रवेश कोड', 'हा कोड ५ मिनिटांसाठी वैध आहे. तो कोणालाही सांगू नका.'],
  hindi: ['AgroAssist लॉगिन कोड', 'यह कोड 5 मिनट तक मान्य है। इसे किसी से साझा न करें।'],
  kannada: ['AgroAssist ಲಾಗಿನ್ ಕೋಡ್', 'ಈ ಕೋಡ್ 5 ನಿಮಿಷಗಳವರೆಗೆ ಮಾನ್ಯ. ಇದನ್ನು ಯಾರೊಂದಿಗೂ ಹಂಚಿಕೊಳ್ಳಬೇಡಿ.'],
  telugu: ['AgroAssist లాగిన్ కోడ్', 'ఈ కోడ్ 5 నిమిషాలు చెల్లుతుంది. ఎవరితోనూ పంచుకోవద్దు.'],
}

const recovery = {
  punjabi: 'AgroAssist ਪਾਸਵਰਡ ਰੀਸੈੱਟ ਕੋਡ',
  english: 'Your AgroAssist password reset code',
  marathi: 'AgroAssist पासवर्ड बदलण्याचा कोड',
  hindi: 'AgroAssist पासवर्ड बदलने का कोड',
  telugu: 'AgroAssist పాస్‌వర్డ్ రీసెట్ కోడ్',
  kannada: 'AgroAssist ಪಾಸ್‌ವರ್ಡ್ ಮರುಹೊಂದಿಸುವ ಕೋಡ್',
}

export function loginTransport(env) {
  if (env.EMAIL_OTP_TRANSPORT === 'gmail_api') return gmailTransport(env)
  if (env.EMAIL_OTP_TRANSPORT !== 'smtp') throw Error('Email disabled')
  return smtpTransport({ host: env.SMTP_HOST, port: env.SMTP_PORT,
    user: env.SMTP_USER, pass: env.SMTP_PASS })
}

const changed = {
  punjabi: ['AgroAssist ਪਾਸਵਰਡ ਬਦਲਿਆ ਗਿਆ', 'ਜੇ ਤੁਸੀਂ ਇਹ ਤਬਦੀਲੀ ਨਹੀਂ ਕੀਤੀ ਤਾਂ ਤੁਰੰਤ ਪਾਸਵਰਡ ਬਦਲੋ।'],
  english: ['AgroAssist password changed', 'If this was not you, reset your password immediately.'],
  marathi: ['AgroAssist पासवर्ड बदलला', 'तुम्ही हा बदल केला नसल्यास लगेच पासवर्ड बदला.'],
  hindi: ['AgroAssist पासवर्ड बदला गया', 'यदि आपने यह बदलाव नहीं किया तो तुरंत पासवर्ड बदलें।'],
  telugu: ['AgroAssist పాస్‌వర్డ్ మార్చబడింది', 'మీరు మార్చకపోతే వెంటనే పాస్‌వర్డ్ మార్చండి.'],
  kannada: ['AgroAssist ಪಾಸ್‌ವರ್ಡ್ ಬದಲಿಸಲಾಗಿದೆ', 'ನೀವು ಬದಲಿಸದಿದ್ದರೆ ತಕ್ಷಣ ಪಾಸ್‌ವರ್ಡ್ ಬದಲಿಸಿ.'],
}

export function sendLogin(transport, from, { email, code, language, purpose = 'login' }) {
  if (![email, from].every(v => typeof v === 'string' && /^[^\s@,;<>"]+@[^\s@,;<>"]+$/u.test(v))
      || !['login', 'reset', 'changed'].includes(purpose)) throw Error('Invalid login message')
  if (purpose === 'changed') {
    const [subject, text] = Object.hasOwn(changed, language) ? changed[language] : changed.english
    return transport.sendMail({ from: { name: 'AgroAssist', address: from }, to: { address: email }, subject, text, html: brandedHtml(subject, text) })
  }
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) throw Error('Invalid code')
  const [title, note] = Object.hasOwn(messages, language) ? messages[language] : messages.english
  const subject = purpose === 'reset'
    ? (Object.hasOwn(recovery, language) ? recovery[language] : recovery.english) : title
  return transport.sendMail({ from: { name: 'AgroAssist', address: from }, to: { address: email },
    subject, text: [subject, code, note].join('\n\n'), html: brandedHtml(subject, [code, note].join('\n\n')) })
}
