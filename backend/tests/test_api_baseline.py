import unittest
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from bson import ObjectId
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1.routes.auth_routes import router as auth_router
from app.core.auth import get_current_farmer
from app.db.mongodb import get_db


class ApiBaselineTests(unittest.TestCase):
    def test_local_mode_rejects_hosted_ai_requests(self):
        from app.api.v1.routes.chat import router as chat_router
        from app.api.v1.routes.predications import router as prediction_router

        app = FastAPI()
        app.include_router(chat_router)
        app.include_router(prediction_router)
        app.dependency_overrides[get_current_farmer] = lambda: {"_id": ObjectId()}
        with patch("app.config.settings.APP_ENV", "local"), TestClient(app) as client:
            chat = client.post("/chat/message", json={"message": "Check my crop"})
            scan = client.post(
                "/predictions/analyze",
                files={"file": ("crop.jpg", b"unused", "image/jpeg")},
                data={"plant_name": "sugarcane"},
            )
        for response in (chat, scan):
            self.assertEqual(response.status_code, 503)
            self.assertEqual(response.json()["detail"], "AI services are disabled in local mode.")

    def test_health(self):
        from app.main import app

        with (
            patch("app.main.settings.SECRET_KEY", "test-only-key"),
            patch("app.main.connect_db", new_callable=AsyncMock) as connect_db,
            patch("app.main.close_db", new_callable=AsyncMock) as close_db,
            patch("app.main.settings.OTP_PROVIDER", "console"),
            patch("app.main.settings.APP_ENV", "local"),
            patch(
                "app.memory.conversation_memory.ConversationMemory.ensure_ttl_index",
                new_callable=AsyncMock,
            ),
        ):
            with TestClient(app) as client:
                response = client.get("/health")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "healthy")
        connect_db.assert_awaited_once()
        close_db.assert_awaited_once()

    def test_mobile_routes_are_registered(self):
        from app.main import app

        expected = {
            "/api/v1/auth/send-otp": {"post"},
            "/api/v1/auth/verify-otp": {"post"},
            "/api/v1/auth/complete-profile": {"post"},
            "/api/v1/auth/refresh": {"post"},
            "/api/v1/auth/me": {"get", "put"},
            "/api/v1/auth/me/farm": {"put"},
            "/api/v1/predictions/analyze": {"post"},
            "/api/v1/chat/message": {"post"},
            "/api/v1/orders": {"get", "post"},
            "/api/v1/chat/memory": {"get", "delete"},
        }
        paths = app.openapi()["paths"]
        for path, methods in expected.items():
            with self.subTest(path=path):
                self.assertTrue(methods <= paths.get(path, {}).keys())

    def test_mobile_farm_payload_reaches_service(self):
        app = FastAPI()
        app.include_router(auth_router, prefix="/api/v1/auth")
        farmer_id = ObjectId()
        farm = {"crop_type": "sugarcane", "area_acres": 2.5, "irrigation_type": "drip"}
        updated = {
            "id": str(farmer_id),
            "phone": "+919876543210",
            "farm": farm,
            "created_at": datetime.now(timezone.utc),
        }
        with (
            patch.dict(
                app.dependency_overrides,
                {
                    get_current_farmer: lambda: {"_id": farmer_id},
                    get_db: lambda: SimpleNamespace(farmers=object()),
                },
            ),
            patch(
                "app.api.v1.routes.auth_routes.FarmerService.update_farm",
                new_callable=AsyncMock,
                return_value=updated,
            ) as update_farm,
        ):
            response = TestClient(app).put("/api/v1/auth/me/farm", json={"farm": farm})

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["farm"]["irrigation_type"], "drip")
        update_farm.assert_awaited_once()
        saved_id, payload = update_farm.await_args.args
        self.assertEqual(saved_id, str(farmer_id))
        self.assertEqual(payload.farm.model_dump(exclude_none=True), farm)
