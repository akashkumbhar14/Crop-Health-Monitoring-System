import unittest
from collections import Counter

from bson import ObjectId
import mongomock

from app.db.order_audit import rehearse


class OrderAuditTests(unittest.TestCase):
    def test_disposable_copy_restore_and_retry(self):
        db = mongomock.MongoClient().audit
        first, second = db.farmers.insert_many([{}, {}]).inserted_ids
        db.orders.create_index([("farmer_id", 1), ("request_id", 1)], unique=True)
        for owner, request in [(str(first), "one"), (first, "two"), (str(second), "one")]:
            db.orders.insert_one({"farmer_id": owner, "request_id": request})
        backup = list(db.orders.find())
        report, changes = rehearse(db.farmers.find(), db.orders.find())
        self.assertEqual(report["types"], {"str": 2, "ObjectId": 1})
        self.assertEqual(report["issues"], {})
        for key, (old, new) in changes.items():
            db.orders.update_one({"_id": key, "farmer_id": old}, {"$set": {"farmer_id": new}})
        self.assertEqual(Counter(row["farmer_id"] for row in db.orders.find()), {first: 2, second: 1})
        self.assertEqual(rehearse(db.farmers.find(), db.orders.find())[1], {})
        for key, (old, new) in changes.items():
            db.orders.update_one({"_id": key, "farmer_id": new}, {"$set": {"farmer_id": old}})
        self.assertEqual(list(db.orders.find()), backup)

    def test_conflicts_block_entire_batch(self):
        owner = ObjectId()
        rows = [{"_id": ObjectId(), "farmer_id": value, "request_id": "same"}
                for value in (str(owner), owner, ObjectId(), "bad")]
        report, changes = rehearse([{"_id": owner}], rows)
        self.assertEqual(report["issues"], {"duplicate_checkout": 1, "missing_farmer": 1,
                                            "invalid_owner": 1})
        self.assertEqual(changes, {})
