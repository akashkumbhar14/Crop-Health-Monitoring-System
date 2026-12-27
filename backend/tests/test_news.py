import unittest
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from bson import ObjectId
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1.routes.news import router
from app.core.auth import get_current_farmer
from app.db.mongodb import get_db
from app.services.news import parse_feed, rank, shared_feed, SEARCH
from app.services import news_translation
import httpx


class FeedTests(unittest.TestCase):
    def test_marathi_preserves_images_and_missing_images(self):
        raw = """<rss xmlns:media="http://search.yahoo.com/mrss/"><channel>
        <item><title>ऊस - Agrowon</title><source>Agrowon</source><link>https://example.com/a</link>
        <pubDate>Sun, 27 Dec 2026 02:00:00 GMT</pubDate>
        <description>&lt;p&gt;शेती&lt;/p&gt;</description>
        <media:thumbnail url="https://example.com/a.jpg"/></item>
        <item><title>भात</title><link>https://example.com/b</link>
        <pubDate>Sat, 26 Dec 2026 02:00:00 GMT</pubDate></item></channel></rss>"""
        now = datetime(2026, 12, 27, 6, tzinfo=timezone.utc)
        items = parse_feed(raw.encode(), "Agrowon", "marathi", now)
        self.assertEqual(items[0]["title"], "ऊस")
        self.assertEqual(items[0]["description"], "शेती")
        self.assertEqual(items[0]["image"], "https://example.com/a.jpg")
        self.assertIsNone(items[1]["image"])
        self.assertEqual(len(rank(items * 2, {})), 2)
        for bad in [raw.replace("2026", "2020"), raw.replace("2026", "2027"),
                    raw.replace("https:", "javascript:")]:
            self.assertEqual(parse_feed(bad.encode(), "Agrowon", "marathi", now), [])

    def test_location_and_crop_ranking_do_not_change_cached_feed(self):
        items = [dict(title=title, description="", image=None, published="2026-12-27", link=title)
                 for title in ["पाऊस", "ऊस", "कोल्हापूर", "पुणे"]]
        farm = {"crop_type": "Sugarcane", "boundary": [[74.2, 16.6], [74.3, 16.6], [74.2, 16.7]]}
        results = rank(items, farm)
        self.assertEqual(results[0]["title"], "कोल्हापूर")
        self.assertEqual(results[1]["match"], "Crop match")
        self.assertEqual(results[1]["title"], "ऊस")
        farm["boundary"] = [[73.8, 18.5], [73.9, 18.5], [73.8, 18.6]]
        self.assertEqual(rank(items, farm)[0]["title"], "पुणे")
        self.assertTrue(all(row["match"] == "National feed" for row in rank(items, {})))
        self.assertNotIn("match", items[0])

    @patch("app.api.v1.routes.news.shared_feed", new_callable=AsyncMock, return_value=[])
    def test_scoped_lookup_and_fallback(self, feeds):
        app = FastAPI()
        app.include_router(router)
        owner, field = ObjectId(), ObjectId()
        find = AsyncMock(return_value=None)
        app.dependency_overrides[get_db] = lambda: SimpleNamespace(farms=SimpleNamespace(find_one=find))
        app.dependency_overrides[get_current_farmer] = lambda: {"_id": owner}
        client = TestClient(app)
        path = f"/news?language=punjabi&farm_id={field}"
        self.assertEqual(client.get(path).status_code, 404)
        self.assertEqual(find.await_args.args[0], {"farmer_id": owner, "_id": field})
        feeds.assert_not_called()
        find.return_value = {"crop_type": "Wheat"}
        self.assertEqual(client.get(path).json(), {"items": []})
        feeds.assert_awaited_once_with({"crop_type": "Wheat"})
        self.assertEqual(client.get("/news?language=unknown").status_code, 422)


class TranslationTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.story = dict(title="ऊस", description="", source="Agrowon", published="2026-12-27",
                          link="https://example.org/story", image="https://example.org/photo.jpg",
                          language="marathi")
        self.enterContext(patch.object(news_translation, "settings",
                                      SimpleNamespace(GROQ_API_KEY="test", is_local=False)))
        self.enterContext(patch.object(news_translation, "_cache", {}))
        self.enterContext(patch.object(news_translation, "_retry_at", 0))

    async def test_one_story_keeps_its_photo_in_every_language(self):
        async def source(language):
            if language == "marathi":
                return [self.story]
            return [dict(self.story, title="Other news", image=None)]

        titles = dict(hindi="गन्ना", english="Sugarcane", kannada="ಕಬ್ಬು", punjabi="ਗੰਨਾ",
                      telugu="చెరకు", marathi="ऊस")
        with patch("app.services.news.headlines", side_effect=source):
            stories = await shared_feed({})
        self.assertEqual(len(stories), 1)
        for language in SEARCH:
            with patch.object(news_translation, "translate_batch", new_callable=AsyncMock,
                              return_value={"0": [titles[language], ""]}) as translate:
                for _ in range(2):
                    result = await news_translation.localized(stories, language)
                    self.assertEqual(result[0], dict(stories[0], title=titles[language], language=language))
                if language != "marathi":
                    translate.assert_awaited_once_with({"0": ["ऊस", ""]}, language)
        self.assertEqual(stories[0]["title"], "ऊस")

    async def test_failure_preserves_original_and_backs_off(self):
        with patch.object(news_translation, "translate_batch", side_effect=httpx.ReadTimeout("test")) as call:
            for _ in range(2):
                self.assertEqual(await news_translation.localized([self.story], "hindi"), [self.story])
            self.assertEqual(call.await_count, 1)
