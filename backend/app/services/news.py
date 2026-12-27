"""Cache public feeds by language. Match farms locally, after reading the cache."""
import asyncio
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from html import unescape
from math import cos, radians, hypot
import re
from time import monotonic
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET

import httpx
from shapely.geometry import Polygon

PUBLISHERS = {
    "marathi": ("Agrowon", "https://agrowon.esakal.com/feed"),
    "english": ("The Hindu", "https://www.thehindu.com/sci-tech/agriculture/feeder/default.rss"),
    "kannada": ("Krushi Kamitra", "https://www.krushikamitra.com/feed/"),
}
SEARCH = {
    "english": ("en", "agriculture India"), "marathi": ("mr", "शेती"),
    "hindi": ("hi", "खेती"), "telugu": ("te", "వ్యవసాయం"),
    "punjabi": ("pa", "ਖੇਤੀਬਾੜੀ"), "kannada": ("kn", "ಕೃಷಿ"),
}
# Nearby city mentions are a relevance signal, never a district determination.
PLACES = [
    (16.70, 74.24, "kolhapur कोल्हापूर कोल्हापुर ಕೊಲ್ಹಾಪುರ"),
    (16.85, 74.58, "sangli सांगली"),
    (15.85, 74.50, "belagavi belgaum ಬೆಳಗಾವಿ बेळगाव"),
    (17.68, 74.02, "satara सातारा सतारा"),
    (18.52, 73.86, "pune पुणे"),
    (19.99, 73.79, "nashik नाशिक नासिक"),
    (17.66, 75.91, "solapur सोलापूर सोलापुर"),
    (21.15, 79.09, "nagpur नागपूर नागपुर"),
    (12.97, 77.59, "bengaluru ಬೆಂಗಳೂರು"),
    (12.30, 76.64, "mysuru ಮೈಸೂರು"),
    (15.46, 75.01, "dharwad ಧಾರವಾಡ"),
    (17.39, 78.49, "hyderabad హైదరాబాద్"),
    (16.51, 80.65, "vijayawada విజయవాడ"),
    (17.97, 79.59, "warangal వరంగల్"),
    (30.90, 75.86, "ludhiana ਲੁਧਿਆਣਾ लुधियाना"),
    (31.63, 74.87, "amritsar ਅੰਮ੍ਰਿਤਸਰ अमृतसर"),
    (30.34, 76.39, "patiala ਪਟਿਆਲਾ पटियाला"),
    (26.85, 80.95, "lucknow लखनऊ"),
    (23.26, 77.41, "bhopal भोपाल"),
    (26.91, 75.79, "jaipur जयपुर"),
]
CROPS = [
    "sugarcane ऊस गन्ना ಕಬ್ಬ చెరకు ਗੰਨਾ", "wheat गहू गेहूं गेहूँ ಗೋಧಿ గోధుమ ਕਣਕ",
    "rice paddy तांदूळ भात धान ಅಕ್ಕಿ ಭತ್ತ వరి ਝੋਨਾ", "tomato टोमॅटो टमाटर ಟೊಮೆಟೊ ಟೊಮೇಟೊ టమాటా ਟਮਾਟਰ",
    "cotton कापूस कपास ಹತ್ತಿ పత్తి ਕਪਾਹ", "soybean सोयाबीन ಸೋಯಾಬೀನ್ సోయాబీన్ ਸੋਇਆਬੀਨ",
]
_cache = {}
_locks = {lang: asyncio.Lock() for lang in SEARCH}


def clean(value):
    return " ".join(re.sub(r"<[^>]*>", " ", unescape(value or "")).split())


def secure(url):
    try:
        parsed = urlsplit((url or "").strip())
        if parsed.scheme == "https" and parsed.hostname and not parsed.username:
            return parsed.geturl()
    except ValueError:
        pass
    return None


def picture(item):
    for node in item:
        tag = node.tag.split("}")[-1]
        if tag in ("thumbnail", "enclosure", "content") and (
            tag == "thumbnail" or node.get("type", "").startswith("image/")
            or node.get("medium") == "image" or re.search(r"\.(jpg|jpeg|webp|png)\b", node.get("url", ""), re.I)
        ):
            url = secure(node.get("url"))
            if url:
                return url
    return None


def parse_feed(raw, publisher, language, now):
    if b"<!DOCTYPE" in raw.upper() or b"\0" in raw:
        raise ValueError("Unsupported RSS")
    articles = []
    for item in ET.fromstring(raw).findall("./channel/item")[:120]:
        link = secure(item.findtext("link"))
        title = clean(item.findtext("title"))
        source = clean(item.findtext("source")) or publisher
        title = title.removesuffix(" - " + source).strip()
        try:
            date = parsedate_to_datetime(item.findtext("pubDate") or "").astimezone(timezone.utc)
        except (ValueError, TypeError, OverflowError):
            continue
        if not link or not title or not now - timedelta(days=14) <= date <= now:
            continue
        summary = clean(item.findtext("description"))
        if language == "kannada" and not re.search("ಕೃಷಿ|ರೈತ|ಬೆಳೆ|ಬೀಜ|ತೋಟ|ಬೆಲೆ|ಮಳೆ|ಗೊಬ್ಬರ|ಕಿಸಾನ್", title + summary):
            continue
        if publisher == "Google News" or summary.startswith(title):
            summary = ""
        articles.append(dict(title=title, description=summary[:400], link=link, image=picture(item),
                             source=source, published=date.isoformat(), language=language))
    return articles


async def fetch(client, publisher, url, language, params=None):
    try:
        raw = bytearray()
        async with client.stream("GET", url, params=params) as response:
            response.raise_for_status()
            async for chunk in response.aiter_bytes():
                raw.extend(chunk)
                if len(raw) > 2_000_000:
                    return []
        return parse_feed(bytes(raw), publisher, language, datetime.now(timezone.utc))
    except (httpx.HTTPError, ET.ParseError, ValueError):
        return []


async def shared_feed(farm):
    """Choose stories once, independent of the display language."""
    feeds = await asyncio.gather(*(headlines(lang) for lang in SEARCH))
    items = [item for feed in feeds for item in feed]
    # Prefer real publisher photos. Keep text-only stories if photo feeds go offline.
    photos = [item for item in items if item["image"]]
    return rank(photos or items, farm)


async def headlines(language):
    async with _locks[language]:
        until, items = _cache.get(language, (0, []))
        if monotonic() < until:
            return items
        code, topic = SEARCH[language]
        async with httpx.AsyncClient(timeout=5, follow_redirects=True) as client:
            requests = [fetch(client, "Google News", "https://news.google.com/rss/search", language,
                              {"q": topic + " when:14d", "hl": code, "gl": "IN", "ceid": "IN:" + code})]
            if language in PUBLISHERS:
                requests.insert(0, fetch(client, *PUBLISHERS[language], language))
            results = await asyncio.gather(*requests)
        items = [article for feed in results for article in feed]
        _cache[language] = (monotonic() + (900 if items else 60), items)
        return items


def mentions(text, words):
    # Require a word start so the Marathi word for rain (पाऊस) does not match sugarcane (ऊस).
    return any(re.search(r"(?<![\w\u0900-\u0dff])" + re.escape(word) + (r"(?!\w)" if word.isascii() else ""), text)
               for word in words)


def rank(items, farm):
    nearby = []
    if farm.get("boundary"):
        point = Polygon(farm["boundary"]).representative_point()
        for lat, lon, names in PLACES:
            if 111 * hypot(point.y - lat, (point.x - lon) * cos(radians(lat))) <= 55:
                nearby.extend(names.split())
    crop = (farm.get("crop_type") or "").strip().casefold()
    terms = next((row.split() for row in CROPS if crop in row.split()), [])
    ranked = []
    for item in items:
        text = (item["title"] + " " + item["description"]).casefold()
        region, related = mentions(text, nearby), mentions(text, terms)
        ranked.append(((region, related, item["published"][:10], bool(item["image"]), item["published"]),
                       dict(item, match="Regional match" if region else "Crop match" if related else "National feed")))
    seen, links, result = set(), set(), []
    for _, item in sorted(ranked, key=lambda pair: pair[0], reverse=True):
        key = item["title"].casefold()
        if key not in seen and item["link"] not in links:
            seen.add(key)
            links.add(item["link"])
            result.append(item)
    return result[:9]
