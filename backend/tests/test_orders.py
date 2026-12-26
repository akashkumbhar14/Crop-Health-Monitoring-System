import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock

import mongomock
from bson import ObjectId
from pymongo.errors import DuplicateKeyError
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1.routes.orders import router
from app.core.auth import get_current_farmer
from app.db.mongodb import get_db


class OrderTests(unittest.TestCase):
    def setUp(self):
        records = mongomock.MongoClient().test.orders
        records.create_index([("farmer_id", 1), ("request_id", 1)], unique=True)
        self.records = records

        class Cursor:
            def __init__(self, query):
                self.cursor = records.find(query)

            def sort(self, key, direction):
                self.cursor.sort(key, direction)
                return self

            async def limit(self, count):
                for record in self.cursor.limit(count):
                    yield record

        collection = SimpleNamespace(
            find_one=AsyncMock(side_effect=records.find_one),
            find_one_and_update=AsyncMock(side_effect=records.find_one_and_update),
            find=Cursor,
        )
        app = FastAPI()
        app.include_router(router)
        self.collection = collection
        self.owner = ObjectId()
        app.dependency_overrides[get_db] = lambda: SimpleNamespace(orders=collection)
        app.dependency_overrides[get_current_farmer] = lambda: {"_id": self.owner}
        self.client = TestClient(app)
        self.payload = {
            "request_id": "sample-order-01",
            "delivery": {"name": "Demo Farmer", "street": "Sample Road", "city": "Pune",
                         "state": "Maharashtra", "pin": "411001", "phone": "9876543210"},
            "items": {"prod_1": 2}, "expected_total": 1700,
        }

    def test_cash_order_retry_and_private_history(self):
        receipt = self.client.post("/orders", json=self.payload)
        self.assertEqual(receipt.status_code, 200)
        self.assertEqual(receipt.json()["payment"], "cash_on_delivery")
        self.assertEqual(receipt.json()["total"], 1700)
        self.assertEqual(self.client.post("/orders", json=self.payload).json(), receipt.json())
        self.assertEqual(self.client.get("/orders").json(), [receipt.json()])
        self.assertEqual(self.records.find_one()["farmer_id"], self.owner)
        self.owner = ObjectId()
        self.assertEqual(self.client.get("/orders").json(), [])

    def test_legacy_owner_retry_and_isolation(self):
        receipt = self.client.post("/orders", json=self.payload).json()
        self.records.update_one({}, {"$set": {"farmer_id": str(self.owner)}})
        self.assertEqual(self.client.get("/orders").json(), [receipt])
        self.assertEqual(self.client.post("/orders", json=self.payload).json(), receipt)
        changed = {**self.payload, "items": {"prod_1": 1}, "expected_total": 850}
        self.assertEqual(self.client.post("/orders", json=changed).status_code, 409)
        self.assertEqual(self.records.find_one()["farmer_id"], str(self.owner))
        self.owner = ObjectId()
        self.assertEqual(self.client.get("/orders").json(), [])
        other = self.client.post("/orders", json=self.payload).json()
        self.assertNotEqual(other["id"], receipt["id"])
        self.assertEqual(self.records.count_documents({}), 2)

    def test_concurrent_insert_returns_existing_receipt(self):
        receipt = self.client.post("/orders", json=self.payload).json()
        self.collection.find_one_and_update.side_effect = DuplicateKeyError("duplicate")
        self.assertEqual(self.client.post("/orders", json=self.payload).json(), receipt)

    def test_reject_invalid_checkout(self):
        for changes in [
            {"expected_total": 1}, {"items": {"prod_1": 0}}, {"items": {"unknown": 1}},
            {"delivery": {**self.payload["delivery"], "pin": "000000"}},
            {"payment": "online"},
        ]:
            with self.subTest(changes=changes):
                response = self.client.post("/orders", json={**self.payload, **changes})
                self.assertIn(response.status_code, (409, 422))
        self.assertEqual(self.records.count_documents({}), 0)
