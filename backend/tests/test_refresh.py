import asyncio
import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import mongomock
from bson import ObjectId
from fastapi import HTTPException

from app.api.v1.routes.farms import monitor, save_boundary
from app.schemas.farm import Boundary


POINTS = [(74, 17), (74.001, 17), (74.001, 17.001), (74, 17.001)]
READING = {"date": "2026-01-01", "ndvi": 0.65, "coverage": 90}


class RefreshTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.fields = mongomock.MongoClient().test.farms
        self.db = SimpleNamespace(farms=SimpleNamespace(
            find_one=AsyncMock(side_effect=self.fields.find_one),
            find_one_and_update=AsyncMock(side_effect=self.fields.find_one_and_update),
            update_one=AsyncMock(side_effect=self.fields.update_one)))
        self.owner = {"_id": ObjectId()}
        self.oid = self.add_farm("East")
        self.enterContext(patch("app.services.monitoring.settings", is_local=False))
        self.fetch = self.enterContext(patch("app.services.monitoring.fetch_observations",
                                             return_value=[READING]))

    def add_farm(self, name):
        return self.fields.insert_one(dict(farmer_id=self.owner["_id"], name=name,
            crop_type="Sugarcane", area_acres=3, boundary=POINTS, version=1)).inserted_id

    def check(self, oid=None):
        return monitor(str(oid or self.oid), self.owner, self.db)

    async def pause_refresh(self):
        started = asyncio.Event()
        resume = asyncio.Event()

        async def fetch(points):
            if not started.is_set():
                started.set()
                await resume.wait()
            return [READING]

        self.fetch.side_effect = fetch
        task = asyncio.create_task(self.check())
        await asyncio.wait_for(started.wait(), timeout=3)
        return task, resume

    async def test_concurrent_checks_share_one_refresh(self):
        first, resume = await self.pause_refresh()
        try:
            second, = await asyncio.gather(self.check(), return_exceptions=True)
        finally:
            resume.set()
            result = await first
        self.assertEqual(self.fetch.await_count, 1)
        self.assertIsInstance(second, HTTPException)
        self.assertEqual(second.status_code, 423)
        self.assertEqual(result.readings, [READING])
        self.assertEqual((await self.check()).readings, [READING])
        self.fetch.assert_awaited_once()

    async def test_other_farm_and_owner_isolation(self):
        first, resume = await self.pause_refresh()
        try:
            other = self.add_farm("West")
            self.assertEqual((await self.check(other)).id, str(other))
            with self.assertRaises(HTTPException) as denied:
                await monitor(str(self.oid), {"_id": ObjectId()}, self.db)
            self.assertEqual(denied.exception.status_code, 404)
        finally:
            resume.set()
            await first
        self.assertEqual(self.fetch.await_count, 2)

    async def test_failure_releases_claim_for_retry(self):
        self.fetch.side_effect = [ValueError("Incomplete statistics"), [READING]]
        with self.assertRaises(HTTPException) as failed:
            await self.check()
        self.assertEqual(failed.exception.status_code, 502)
        field = self.fields.find_one({"_id": self.oid})
        self.assertNotIn("refresh_claim", field)
        self.assertNotIn("checked_at", field)
        self.assertEqual((await self.check()).readings, [READING])

    async def test_cancelled_refresh_releases_claim(self):
        task, _ = await self.pause_refresh()
        task.cancel()
        with self.assertRaises(asyncio.CancelledError):
            await task
        self.assertNotIn("refresh_claim", self.fields.find_one({"_id": self.oid}))

    async def test_timeout_preserves_expired_cache_for_retry(self):
        checked = datetime(2025, 1, 1)
        self.fields.update_one({"_id": self.oid}, {"$set": {
            "checked_at": checked, "readings": [READING]}})
        self.fetch.side_effect = TimeoutError
        with self.assertRaises(HTTPException) as failed:
            await self.check()
        self.assertEqual(failed.exception.status_code, 502)
        field = self.fields.find_one({"_id": self.oid})
        self.assertEqual(field["checked_at"], checked)
        self.assertEqual(field["readings"], [READING])
        self.assertNotIn("refresh_claim", field)

    async def test_remap_invalidates_in_flight_refresh(self):
        first, resume = await self.pause_refresh()
        try:
            await save_boundary(str(self.oid), Boundary(points=POINTS[:3], version=1),
                                self.owner, self.db)
            self.assertNotIn("refresh_claim", self.fields.find_one({"_id": self.oid}))
        finally:
            resume.set()
        with self.assertRaises(HTTPException) as stale:
            await first
        self.assertEqual(stale.exception.status_code, 409)
        self.assertEqual(self.fields.find_one({"_id": self.oid})["readings"], [])
        self.assertEqual((await self.check()).version, 2)

    async def test_expired_claim_replaced_and_old_worker_cannot_clear_it(self):
        first, old_resume = await self.pause_refresh()
        self.fields.update_one({"_id": self.oid}, {"$set": {
            "refresh_claim.expires_at": datetime.now(timezone.utc) - timedelta(seconds=1)}})
        second, resume = await self.pause_refresh()
        try:
            old_resume.set()
            with self.assertRaises(HTTPException) as stale:
                await first
            self.assertEqual(stale.exception.status_code, 409)
            with self.assertRaises(HTTPException) as busy:
                await self.check()
            self.assertEqual(busy.exception.status_code, 423)
        finally:
            resume.set()
            await second
        self.assertEqual(self.fetch.await_count, 2)

    async def test_expired_worker_cannot_save_even_without_replacement(self):
        first, resume = await self.pause_refresh()
        self.fields.update_one({"_id": self.oid}, {"$set": {
            "refresh_claim.expires_at": datetime.now(timezone.utc) - timedelta(seconds=1)}})
        resume.set()
        with self.assertRaises(HTTPException) as stale:
            await first
        self.assertEqual(stale.exception.status_code, 409)
        self.assertNotIn("checked_at", self.fields.find_one({"_id": self.oid}))

    async def test_completed_refresh_between_read_and_claim(self):
        def finish_before_claim(query, update, **kwargs):
            self.fields.update_one({"_id": self.oid}, {"$set": {
                "checked_at": datetime.now(timezone.utc), "readings": [READING]}})
            return self.fields.find_one_and_update(query, update, **kwargs)

        self.db.farms.find_one_and_update.side_effect = finish_before_claim
        self.assertEqual((await self.check()).readings, [READING])
        self.fetch.assert_not_awaited()

    async def test_expired_cache_merges_unique_dates_newest_first(self):
        today = datetime.fromisoformat(READING["date"]).date()
        dates = [(today - timedelta(days=i)).isoformat() for i in range(61)]
        previous = [dict(READING, date=day, ndvi=0.4) for day in dates[1:]]
        self.fields.update_one({"_id": self.oid}, {"$set": {
            "checked_at": datetime.now(timezone.utc) - timedelta(hours=13), "readings": previous}})
        self.fetch.return_value = [READING, dict(READING, date=dates[1]), READING]
        result = await self.check()
        self.assertEqual([r["date"] for r in result.readings], dates[:60])
        self.assertEqual(result.readings[1]["ndvi"], READING["ndvi"])
        self.assertNotIn("refresh_claim", self.fields.find_one({"_id": self.oid}))
