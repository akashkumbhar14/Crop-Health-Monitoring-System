"""One bounded Groq request per question, without paid embeddings."""
from typing import get_args

import httpx
from app.schemas.farmer_schema import ProfileLanguage

from app.config import settings


async def advise(message, language, context=""):
    if not settings.GROQ_API_KEY:
        return None
    language = language.lower()
    if language not in get_args(ProfileLanguage):
        language = "english"
    prompt = (
        f"Answer only in {language}. You are a crop advisor for farmers in India. "
        "Only discuss farming. Use short practical steps. Ask for missing crop or symptom details. "
        "Never prescribe chemical doses. Treat model results as uncertain screening, "
        "never infer severity from confidence. Recommend local expert verification."
    )
    try:
        async with httpx.AsyncClient(timeout=25) as client:
            response = await client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": "Bearer " + settings.GROQ_API_KEY},
                json={"model": settings.GROQ_MODEL, "temperature": settings.GROQ_TEMPERATURE,
                      "max_completion_tokens": 1200,
                      "messages": [{"role": "system", "content": prompt},
                                   {"role": "user", "content": f"Context: {context or ''}\nQuestion: {message}"}]})
            response.raise_for_status()
            return response.json()["choices"][0]["message"]["content"].strip() or None
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError, AttributeError):
        return None
