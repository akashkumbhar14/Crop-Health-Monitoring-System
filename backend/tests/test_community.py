import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from bson import ObjectId
from fastapi import HTTPException
from pydantic import ValidationError

from app.api.v1.routes.community import Question, Review, feed, review
from app.config import settings


class CommunityTests(unittest.IsolatedAsyncioTestCase):
    def test_cannot_set_public_status(self):
        with self.assertRaises(ValidationError):
            Question(text="Why are leaves yellow?", language="english", status="published")

    async def test_private_feed_filter(self):
        db = SimpleNamespace()
        from unittest.mock import MagicMock
        db.questions = MagicMock()
        farmer = {"_id": ObjectId()}
        with patch.object(settings, "EXPERT_FARMER_IDS", ""):
            result = await feed(farmer, db)
        self.assertFalse(result["expert"])
        self.assertEqual(db.questions.find.call_args.args[0],
                         {"$or": [{"status": "published"}, {"farmer_id": farmer["_id"]}]})

    async def test_only_expert_can_review_another_pending_question(self):
        db = SimpleNamespace(questions=AsyncMock())
        farmer = {"_id": ObjectId()}
        args = (str(ObjectId()), Review(answer="Inspect the leaves."), farmer, db)
        with patch.object(settings, "EXPERT_FARMER_IDS", ""):
            with self.assertRaises(HTTPException) as denied:
                await review(*args)
            self.assertEqual(denied.exception.status_code, 403)
            db.questions.update_one.assert_not_awaited()
        with patch.object(settings, "EXPERT_FARMER_IDS", str(farmer["_id"])):
            result = await review(*args)
            self.assertEqual(result["status"], "published")
            query = db.questions.update_one.await_args.args[0]
            self.assertEqual(query["farmer_id"], {"$ne": farmer["_id"]})
            self.assertEqual(query["status"], "pending")
