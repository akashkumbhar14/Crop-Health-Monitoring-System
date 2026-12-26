import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app import main
from app.db import mongodb
from preview import preview_app


class PreviewTests(unittest.TestCase):
    def test_ui_preview_uses_local_otp_and_discards_data_between_runs(self):
        original = mongodb._db
        phone = "+919000000001"
        with patch.object(mongodb, "AsyncIOMotorClient") as motor, patch.object(
                main.settings, "APP_ENV", "production"):
            with preview_app() as app, TestClient(app) as client:
                self.assertEqual(client.get("/health").json()["env"], "local")
                with self.assertLogs("app.core.otp", level="WARNING") as logs:
                    response = client.post("/api/v1/auth/send-otp", json={"phone": phone})
                self.assertEqual(response.json()["delivery"], "console")
                tokens = client.post("/api/v1/auth/verify-otp", json={
                    "phone": phone, "otp": logs.records[0].args[-1],
                }).json()
                client.headers["Authorization"] = "Bearer " + tokens["access_token"]
                farm = {"name": "East", "crop_type": "Sugarcane", "area_acres": 3}
                self.assertEqual(client.post("/api/v1/farms", json=farm).status_code, 201)
                self.assertEqual(client.post("/api/v1/farms", json=farm).status_code, 409)
                page = client.get("/api/v1/farms/page").json()
                self.assertEqual([item["name"] for item in page["items"]], ["East"])
                self.assertEqual(client.get("/api/v1/orders/page").json()["items"], [])
            with preview_app() as app, TestClient(app):
                self.assertEqual(mongodb._db.data.farmers.count_documents({}), 0)
                self.assertEqual(mongodb._db.data.farms.count_documents({}), 0)
            motor.assert_not_called()
            self.assertEqual(main.settings.APP_ENV, "production")
            self.assertIs(mongodb._db, original)
