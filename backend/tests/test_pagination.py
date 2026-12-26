from datetime import datetime
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import AsyncMock

import mongomock
from bson import ObjectId
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1.routes import community, farms, orders, predictions
from app.core.auth import get_current_farmer
from app.db.mongodb import get_db


class Collection:
    def __init__(self, rows):
        self.rows = rows
        self.find_one = AsyncMock(side_effect=rows.find_one)

    def find(self, query, projection):
        cursor = self.rows.find(query, projection)

        class Cursor:
            def sort(self, keys):
                cursor.sort(keys)
                return self

            async def limit(self, size):
                for row in cursor.limit(size):
                    yield row

        return Cursor()


class PaginationTests(TestCase):
    def setUp(self):
        self.db = mongomock.MongoClient().test
        self.owner, self.field = ObjectId(), ObjectId()
        db = SimpleNamespace(**{key: Collection(self.db[key]) for key in
                                ("farms", "orders", "disease_detections", "questions")})
        app = FastAPI()
        for module in (community, farms, orders, predictions):
            app.include_router(module.router)
        app.dependency_overrides[get_current_farmer] = lambda: {
            "_id": self.owner, "active_farm_id": self.field}
        app.dependency_overrides[get_db] = lambda: db
        self.client = TestClient(app)

    def pages(self, path, **filters):
        params = {"limit": 3, **filters}
        ids = []
        for _ in range(60):
            result = self.client.get(path, params=params)
            self.assertEqual(result.status_code, 200, result.text)
            page = result.json()
            self.assertLessEqual(len(page["items"]), params["limit"])
            ids.extend(row["id"] for row in page["items"])
            if not page["next"]:
                return ids
            params["after"] = page["next"]
        self.fail("Cursor never ended")

    def test_order_ties_and_legacy_ids(self):
        row = dict(created_at=datetime(2026, 1, 1), delivery={}, items={}, prices={}, total=0,
                   payment="cash_on_delivery", status="placed")
        ids = self.db.orders.insert_many([
            dict(row, farmer_id=self.owner if i % 2 else str(self.owner)) for i in range(54)
        ]).inserted_ids
        other = self.db.orders.insert_one(dict(row, farmer_id=ObjectId())).inserted_id
        self.assertEqual(self.pages("/orders/page"), list(map(str, reversed(ids))))
        for params, code in [({"after": str(other)}, 409), ({"after": "bad"}, 422),
                             ({"limit": 51}, 422), ({"limit": 0}, 422)]:
            self.assertEqual(self.client.get("/orders/page", params=params).status_code, code)

    def test_focused_farm_appears_once(self):
        ids = self.db.farms.insert_many([
            dict(name=name, name_key=name, farmer_id=self.owner, crop_type="Rice", area_acres=1)
            for name in ("aa", "bb", "cc", "dd", "zz")]).inserted_ids
        self.assertEqual(self.pages("/farms/page", focus=str(ids[-1])),
                         list(map(str, [ids[-1], *ids[:-1]])))

    def test_active_scan_scope(self):
        row = dict(farmer_id=self.owner, farm_id=self.field, detected_at=datetime(2026, 1, 1),
                   result={"disease": {"name": "Healthy"}})
        ids = self.db.disease_detections.insert_many([row.copy() for _ in range(32)]).inserted_ids
        self.db.disease_detections.insert_one(dict(row, farm_id=ObjectId()))
        self.db.disease_detections.insert_one(dict(row, farmer_id=ObjectId()))
        self.assertEqual(self.pages("/predictions/history/page", active_only=True),
                         list(map(str, reversed(ids))))
        self.assertEqual(len(self.pages("/predictions/history/page")), 33)

    def test_community_visibility(self):
        row = dict(farmer_id=ObjectId(), text="Example", status="published", language="english",
                   created_at=datetime(2026, 1, 1))
        self.db.questions.insert_many([row.copy() for _ in range(101)])
        self.db.questions.insert_one(dict(row, status="pending"))
        self.db.questions.insert_one(dict(row, status="pending", farmer_id=self.owner))
        self.assertEqual(len(self.pages("/community/page", limit=25)), 102)
