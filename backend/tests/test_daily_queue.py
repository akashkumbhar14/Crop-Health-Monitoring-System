import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock

import mongomock

from app.jobs.queue import DailyQueue


class QueueTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.now = datetime(2026, 1, 1, 4, 30, tzinfo=timezone.utc)
        self.rows = mongomock.MongoClient().test.jobs
        self.queue = DailyQueue(SimpleNamespace(**{
            key: AsyncMock(side_effect=getattr(self.rows, key))
            for key in ("update_one", "update_many", "find_one_and_update")
        }))

    async def test_schedule_and_lease(self):
        q, now = self.queue, self.now
        self.assertFalse(await q.enqueue("field", now - timedelta(seconds=1)))
        self.assertTrue(await q.enqueue("field", now))
        self.assertFalse(await q.enqueue("field", now))
        first = await q.claim(now)
        self.assertIsNone(await q.claim(now))
        later = now + timedelta(minutes=6)
        second = await q.claim(later)
        self.assertFalse(await q.finish(first, later, success=True))
        self.assertTrue(await q.finish(second, later, success=True))
        self.assertIsNone(await q.claim(later))
        self.assertTrue(await q.enqueue("field", now + timedelta(days=1)))

    async def test_retry_limit(self):
        q, now = self.queue, self.now
        await q.enqueue("owner", now)
        for wait in (1, 5, 15, 60, 0):
            job = await q.claim(now)
            await q.finish(job, now, success=False, retryable=True)
            self.assertIsNone(await q.claim(now))
            now += timedelta(minutes=wait)
        self.assertEqual(self.rows.find_one()["state"], "dead")
