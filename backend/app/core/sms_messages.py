"""Localized text for application-managed SMS. Twilio Verify uses its own templates."""
NOTES = {
 "english": "Your AgroAssist verification code is {code}. Valid for 10 minutes. Never share this code.",
 "marathi": "AgroAssist पडताळणी कोड {code} आहे. हा १० मिनिटे वैध आहे. कोणालाही सांगू नका.",
 "hindi": "AgroAssist सत्यापन कोड {code} है। यह 10 मिनट तक मान्य है। इसे किसी से साझा न करें।",
 "telugu": "AgroAssist ధృవీకరణ కోడ్ {code}. ఇది 10 నిమిషాలు చెల్లుతుంది. ఎవరితోనూ పంచుకోవద్దు.",
 "kannada": "AgroAssist ಪರಿಶೀಲನಾ ಕೋಡ್ {code}. ಇದು 10 ನಿಮಿಷ ಮಾನ್ಯ. ಯಾರೊಂದಿಗೂ ಹಂಚಿಕೊಳ್ಳಬೇಡಿ.",
 "punjabi": "AgroAssist ਤਸਦੀਕ ਕੋਡ {code} ਹੈ। ਇਹ 10 ਮਿੰਟ ਲਈ ਵੈਧ ਹੈ। ਕਿਸੇ ਨਾਲ ਸਾਂਝਾ ਨਾ ਕਰੋ।",
}
def sms_code(code, language):
    return NOTES.get(language, NOTES["english"]).format(code=code)
