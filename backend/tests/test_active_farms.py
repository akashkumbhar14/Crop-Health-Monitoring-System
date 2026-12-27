import unittest
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock

import mongomock
from bson import ObjectId
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1.routes.auth_routes import router as auth
from app.api.v1.routes.farms import router as farms
from app.api.v1.routes.predictions import router as predictions
from app.core.auth import get_current_farmer
from app.db.mongodb import get_db


def collection_adapter(collection):
    return SimpleNamespace(**{
        method: AsyncMock(side_effect=getattr(collection, method))
        for method in ("find_one", "find_one_and_update", "update_one")
    })


class ActiveFarmTests(unittest.TestCase):
    def setUp(self):
        self.db = mongomock.MongoClient().test
        self.legacy = {"area_acres": 10, "crop_type": "Rice", "soil_type": "Black Soil"}
        self.owner = self.db.farmers.insert_one({
            "phone": "+12025550120", "farm": self.legacy, "is_profile_complete": True,
            "created_at": datetime.now(timezone.utc),
        }).inserted_id
        self.west = self.db.farms.insert_one({
            "farmer_id": self.owner, "name": "West", "area_acres": 2, "crop_type": "Sugarcane",
            "boundary": [[74, 17], [74.001, 17], [74.001, 17.001], [74, 17.001]],
        }).inserted_id
        self.east = self.db.farms.insert_one({
            "farmer_id": self.owner, "name": "East", "area_acres": 1, "crop_type": "Wheat"
        }).inserted_id
        db = SimpleNamespace(farmers=collection_adapter(self.db.farmers),
                             farms=collection_adapter(self.db.farms))
        self.api_db = db
        app = FastAPI()
        app.include_router(auth)
        app.include_router(farms)
        app.include_router(predictions)
        app.dependency_overrides[get_current_farmer] = lambda: self.db.farmers.find_one({"_id": self.owner})
        app.dependency_overrides[get_db] = lambda: db
        self.client = TestClient(app)

    def activate(self, oid):
        return self.client.put(f"/farms/{oid}/activate")

    def test_mapped_farms_preserve_estimates_and_isolate_updates(self):
        self.api_db.farms.insert_one = AsyncMock(side_effect=self.db.farms.insert_one)
        points = [[74, 17], [74.001, 17], [74.001, 17.001], [74, 17.001]]
        body = {"name": "North", "crop_type": "Rice", "area_acres": 1.5, "boundary": points}
        first = self.client.post("/farms", json=body)
        self.assertEqual(first.status_code, 201, first.text)
        farm = first.json()
        self.assertEqual(farm["boundary"], points)
        self.assertEqual(farm["entered_acres"], 1.5)
        self.assertEqual(farm["area_acres"], farm["mapped_acres"])
        self.assertAlmostEqual(farm["area_acres"], 2.93, places=1)
        self.assertEqual(self.activate(farm["id"]).json()["farm"]["area_acres"], farm["mapped_acres"])
        overwrite = {"active_farm_id": farm["id"], "farm": {"area_acres": 99}}
        self.assertEqual(self.client.put("/me/farm", json=overwrite).status_code, 409)
        other = self.client.post("/farms", json={**body, "name": "South",
            "boundary": [[x + 1, y] for x, y in points]}).json()
        self.assertGreater(self.activate(other["id"]).json()["farm"]["location"]["coordinates"][0], 75)
        url = "/farms/" + farm["id"] + "/boundary"
        change = {"points": points[:3], "version": farm["version"]}
        edited = self.client.put(url, json=change).json()
        self.assertEqual(edited["entered_acres"], 1.5)
        self.assertLess(edited["area_acres"], farm["area_acres"])
        self.assertEqual(self.client.put(url, json=change).status_code, 409)
        self.assertEqual(self.client.get("/me").json()["farm"]["name"], "South")
        self.assertEqual(self.activate(farm["id"]).json()["farm"]["area_acres"], edited["area_acres"])

    def test_invalid_boundary_or_spoofed_area_cannot_leave_a_partial_farm(self):
        before = self.db.farms.count_documents({})
        body = {"name": "North", "crop_type": "Rice", "area_acres": 1.5}
        for extra in [{"boundary": [[74,17],[74.001,17.001],[74.001,17],[74,17.001]]},
                      {"boundary": []}, {"mapped_acres": 5}, {"alerts": True}]:
            self.assertEqual(self.client.post("/farms", json={**body, **extra}).status_code, 422)
        self.assertEqual(self.db.farms.count_documents({}), before)

    def test_selection_persists_without_overwriting_profile(self):
        before = self.client.get("/me").json()
        self.assertEqual(before["farm"]["area_acres"], 10)
        self.assertIsNone(before["active_farm_id"])
        self.assertEqual(self.activate(self.west).status_code, 200)
        selected = self.client.get("/me").json()
        self.assertEqual(selected["active_farm_id"], str(self.west))
        self.assertEqual(selected["farm"]["name"], "West")
        lon, lat = selected["farm"]["location"]["coordinates"]
        self.assertAlmostEqual(lon, 74.0005)
        self.assertAlmostEqual(lat, 17.0005)
        self.assertIsNone(selected["farm"]["soil_type"])
        self.assertEqual(self.db.farmers.find_one()["farm"], self.legacy)
        self.assertIsNone(self.activate(self.east).json()["farm"]["location"])

    def test_invalid_or_foreign_selection_is_rejected(self):
        self.activate(self.west)
        other = self.db.farms.insert_one({"farmer_id": ObjectId()}).inserted_id
        for oid in (other, "bad", ObjectId()):
            self.assertEqual(self.activate(oid).status_code, 404)
        self.assertEqual(self.client.get("/me").json()["active_farm_id"], str(self.west))

    def test_profile_edits_target_only_the_selected_farm(self):
        self.activate(self.west)
        payload = {"active_farm_id": str(self.west), "farm": {"soil_type": "Clay", "area_acres": 3}}
        updated = self.client.put("/me/farm", json=payload).json()
        self.assertEqual(updated["farm"]["area_acres"], 3)
        self.assertEqual(updated["farm"]["crop_type"], "Sugarcane")
        self.assertEqual(self.client.put("/me", json={"language": "hindi"}).json()["farm"]["soil_type"], "Clay")
        self.activate(self.east)
        self.assertEqual(self.client.put("/me/farm", json=payload).status_code, 409)
        self.assertEqual(self.client.get("/me").json()["farm"]["area_acres"], 1)
        self.assertEqual(self.db.farmers.find_one()["farm"], self.legacy)

    def test_history_scopes_active_field_without_losing_older_reports(self):
        reports = self.db.disease_detections
        for owner, field, label in [(self.owner, self.west, "West"), (self.owner, self.east, "East"),
                                    (self.owner, None, "Old"), (ObjectId(), self.west, "Private")]:
            reports.insert_one({"farmer_id": owner, "farm_id": field,
                                "result": {"disease": {"name": label}}})

        class Cursor:
            def __init__(self, *args):
                self.cursor = reports.find(*args)

            def sort(self, *args):
                self.cursor.sort(*args)
                return self

            async def limit(self, count):
                for doc in self.cursor.limit(count):
                    yield doc

        self.api_db.disease_detections = SimpleNamespace(find=Cursor)
        self.activate(self.west)
        selected = self.client.get("/predictions/history?active_only=true").json()
        self.assertEqual([item["result"]["disease"]["name"] for item in selected], ["West"])
        history = self.client.get("/predictions/history").json()
        self.assertEqual({item["result"]["disease"]["name"] for item in history}, {"West", "East", "Old"})

    def test_create_list_and_unavailable_preview(self):
        from unittest.mock import patch

        self.api_db.farms.insert_one = AsyncMock(side_effect=self.db.farms.insert_one)

        class Cursor:
            def __init__(self, query):
                self.cursor = collection.find(query)

            async def sort(self, key, direction):
                for item in self.cursor.sort(key, direction):
                    yield item

        collection = self.db.farms
        self.api_db.farms.find = Cursor
        collection.insert_one({"farmer_id": ObjectId(), "name": "Private"})
        payload = {"name": "North", "crop_type": "Sugarcane", "area_acres": 2}
        created = self.client.post("/farms", json=payload)
        self.assertEqual(created.status_code, 201)
        self.assertEqual(created.json(), {
            **payload, "entered_acres": 2, "id": created.json()["id"], "boundary": None, "mapped_acres": None,
            "readings": [], "checked_at": None, "alerts": False, "version": 0,
        })
        self.assertEqual({row["name"] for row in self.client.get("/farms").json()},
                         {"West", "East", "North"})
        with patch("app.api.v1.routes.farms.settings") as settings:
            settings.is_local = True
            response = self.client.post(f"/farms/{self.west}/imagery",
                                        json={"longitude": 74, "latitude": 17})
            self.assertEqual(response.status_code, 503)

    def test_preview_checks_owner_and_does_not_save_a_boundary(self):
        from unittest.mock import patch

        payload = {"longitude": 74, "latitude": 17}
        with (patch("app.api.v1.routes.farms.settings") as settings,
              patch("app.api.v1.routes.farms.satellite_image", return_value=b"sample") as fetch):
            settings.is_local = False
            foreign = self.db.farms.insert_one({"farmer_id": ObjectId()}).inserted_id
            self.assertEqual(self.client.post(f"/farms/{foreign}/imagery", json=payload).status_code, 404)
            settings.is_local = True
            url = f"/farms/{self.east}/imagery"
            self.assertEqual(self.client.post(url, json=payload).status_code, 503)
            fetch.assert_not_awaited()
            settings.is_local = False
            result = self.client.post(url, json=payload)
            self.assertEqual(result.status_code, 200)
            self.assertEqual(result.json()["span"], 4096)
            fetch.assert_awaited_once_with(74, 17, False, close_up=False)
            near = self.client.post("/farms/draft/imagery", json={**payload, "close_up": True})
            self.assertEqual(near.json()["span"], 512)
            fetch.assert_awaited_with(74, 17, False, close_up=True)
            ndvi = self.client.post(url, json={**payload, "vegetation": True, "close_up": True})
            self.assertEqual(ndvi.json()["span"], 4096)
            fetch.assert_awaited_with(74, 17, True, close_up=False)
            self.assertNotIn("boundary", self.db.farms.find_one({"_id": self.east}))
