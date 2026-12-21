import asyncio
import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import mongomock
from bson import ObjectId
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1.routes.auth_routes import router
from app.core.auth import get_current_farmer
from app.core.otp import OTP_MAX_ATTEMPTS, OTP_TTL_SECONDS, store_otp, verify_otp
from app.db.mongodb import get_db
from app.schemas.farmer_schema import UpdateFarmRequest
from app.services.farmer_service import FarmerService


class OtpTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.enterContext(patch("app.core.otp.settings.OTP_PROVIDER", "console"))
        self.enterContext(patch("app.core.otp.settings.SECRET_KEY", "test-only"))
        self.phone = "+919876543210"
        self.records = mongomock.MongoClient().test.otp_store
        self.records.create_index("phone", unique=True)

        async def read(*args, **kwargs):
            record = self.records.find_one(*args, **kwargs)
            await asyncio.sleep(0)
            return record

        self.store = SimpleNamespace(
            update_one=AsyncMock(side_effect=self.records.update_one),
            find_one=AsyncMock(side_effect=read),
            find_one_and_update=AsyncMock(side_effect=self.records.find_one_and_update),
        )
        self.db = SimpleNamespace(otp_store=self.store)
        await store_otp(self.db, self.phone, "012345")

    async def test_concurrent_verification_only_succeeds_once(self):
        results = await asyncio.gather(
            *(verify_otp(self.db, self.phone, "012345") for _ in range(8))
        )
        self.assertEqual(sum(result["success"] for result in results), 1)
        self.assertEqual(self.records.find_one()["attempts"], 1)

    async def test_expiry_does_not_depend_on_ttl_cleanup(self):
        expired_at = datetime.now(timezone.utc) - timedelta(seconds=OTP_TTL_SECONDS + 1)
        self.records.update_one({"phone": self.phone}, {"$set": {"created_at": expired_at}})

        result = await verify_otp(self.db, self.phone, "012345")

        self.assertFalse(result["success"])
        self.assertEqual(self.records.find_one()["attempts"], 0)

    async def test_concurrent_failures_respect_attempt_limit(self):
        await asyncio.gather(
            *(verify_otp(self.db, self.phone, "123456") for _ in range(8))
        )

        self.assertEqual(self.records.find_one()["attempts"], OTP_MAX_ATTEMPTS)
        self.assertFalse((await verify_otp(self.db, self.phone, "012345"))["success"])

    async def test_resend_invalidates_an_in_flight_verification(self):
        async def read_before_resend(*args, **kwargs):
            previous = self.records.find_one(*args, **kwargs)
            await store_otp(self.db, self.phone, "654321")
            return previous

        self.store.find_one.side_effect = read_before_resend
        result = await verify_otp(self.db, self.phone, "012345")

        self.assertFalse(result["success"])
        self.assertFalse(self.records.find_one()["verified"])
        self.assertEqual(self.records.find_one()["attempts"], 0)


class FarmerProfileTests(unittest.TestCase):
    def setUp(self):
        self.farmer = {
            "_id": ObjectId(),
            "phone": "+919876543210",
            "name": "Original Name",
            "language": "english",
            "created_at": datetime.now(timezone.utc),
        }
        self.collection = SimpleNamespace(find_one_and_update=AsyncMock())
        database = SimpleNamespace(farmers=self.collection)
        app = FastAPI()
        app.include_router(router)
        app.dependency_overrides[get_current_farmer] = lambda: self.farmer
        app.dependency_overrides[get_db] = lambda: database
        self.client = TestClient(app)

    def test_complete_profile_rejects_a_different_phone(self):
        response = self.client.post(
            "/complete-profile", json={"phone": "+919876543211", "name": "Other Name"}
        )

        self.assertEqual(response.status_code, 403)
        self.collection.find_one_and_update.assert_not_awaited()

    def test_profile_edit_normalizes_only_supplied_fields(self):
        self.collection.find_one_and_update.return_value = {
            **self.farmer, "language": "marathi"
        }
        response = self.client.put("/me", json={"language": "  Marathi "})

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["name"], "Original Name")
        query, update = self.collection.find_one_and_update.await_args.args
        self.assertEqual(query, {"_id": self.farmer["_id"]})
        self.assertEqual(update["$set"]["language"], "marathi")
        self.assertNotIn("name", update["$set"])

    def test_invalid_profile_fields_do_not_reach_the_database(self):
        for payload in ({"name": "   "}, {"language": "unsupported"}):
            with self.subTest(payload=payload):
                self.assertEqual(self.client.put("/me", json=payload).status_code, 422)
        self.collection.find_one_and_update.assert_not_awaited()


class FarmUpdateTests(unittest.IsolatedAsyncioTestCase):
    async def test_farm_patch_merges_only_explicit_fields_in_one_write(self):
        farmer_id = ObjectId()
        write = AsyncMock(return_value={"_id": farmer_id, "farm": {"area_acres": None}})
        service = FarmerService(SimpleNamespace(farmers=SimpleNamespace(find_one_and_update=write)))

        await service.update_farm(str(farmer_id), UpdateFarmRequest(farm={"area_acres": None}))

        write.assert_awaited_once()
        query, pipeline = write.await_args.args
        self.assertEqual(query, {"_id": farmer_id})
        self.assertEqual(
            pipeline[0]["$set"]["farm"],
            {"$mergeObjects": ["$farm", {"$literal": {"area_acres": None}}]},
        )
