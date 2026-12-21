import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import mongomock
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1.routes.auth_routes import router
from app.config import settings
from app.core.otp import validate_provider
from app.db.mongodb import get_db


class LoginSetupTests(unittest.TestCase):
    phone = "+919876543210"

    def setUp(self):
        mock = mongomock.MongoClient().test
        self.records = mock.otp_store
        mock.otp_store.create_index("phone", unique=True)
        mock.farmers.create_index("phone", unique=True)

        def collection(source):
            return SimpleNamespace(**{
                method: AsyncMock(side_effect=getattr(source, method))
                for method in ("find_one", "find_one_and_update", "update_one", "insert_one")
            })

        db = SimpleNamespace(otp_store=collection(mock.otp_store), farmers=collection(mock.farmers))
        app = FastAPI()
        app.include_router(router)
        app.dependency_overrides[get_db] = lambda: db
        self.client = TestClient(app)
        self.enterContext(patch.multiple(
            settings, APP_ENV="development", OTP_PROVIDER="twilio_verify",
            TWILIO_ACCOUNT_SID="AC-test", TWILIO_AUTH_TOKEN="test",
            TWILIO_VERIFY_SERVICE_SID="VA-test", SECRET_KEY="unit-test-only-secret-key-32-bytes",
        ))
        self.service = self.enterContext(patch("app.core.otp._verify_service")).return_value
        self.send = self.service.verifications.create
        self.check = self.service.verification_checks.create
        self.send.return_value = SimpleNamespace(status="pending", sid="VE-test")

    def request_code(self):
        return self.client.post("/send-otp", json={"phone": self.phone})

    def verify(self):
        return self.client.post("/verify-otp", json={"phone": self.phone, "otp": "012345"})

    def test_verify_onboards_farmer_and_prevents_replay(self):
        self.assertEqual(self.request_code().status_code, 200)
        self.send.assert_called_once_with(to=self.phone, channel="sms")
        self.assertEqual(self.request_code().status_code, 429)
        self.assertEqual(self.send.call_count, 1)
        self.check.return_value = SimpleNamespace(status="pending")
        self.assertEqual(self.verify().status_code, 400)
        self.check.return_value = SimpleNamespace(status="approved")
        response = self.verify()
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["is_new_farmer"])
        self.check.assert_called_with(verification_sid="VE-test", code="012345")
        self.assertEqual(self.verify().status_code, 400)
        self.assertEqual(self.check.call_count, 2)
        headers = {"Authorization": "Bearer " + response.json()["access_token"]}
        self.assertEqual(self.client.get("/me", headers=headers).json()["phone"], self.phone)

    def test_failed_delivery_cannot_login(self):
        self.send.side_effect = RuntimeError("mock delivery failure")
        self.assertEqual(self.request_code().status_code, 503)
        self.assertEqual(self.verify().status_code, 400)
        self.check.assert_not_called()

    def test_console_mode_never_calls_twilio_or_stores_plaintext(self):
        settings.APP_ENV = "local"
        with patch("app.core.otp.secrets.randbelow", return_value=12345), patch("app.core.otp.logger.warning"):
            response = self.request_code()
        self.assertEqual(response.json()["delivery"], "console")
        self.assertNotIn("012345", response.text)
        self.assertNotIn("otp", self.records.find_one())
        self.assertEqual(self.verify().status_code, 200)
        self.send.assert_not_called()
        self.check.assert_not_called()

    def test_configuration_fails_closed(self):
        settings.TWILIO_VERIFY_SERVICE_SID = ""
        with self.assertRaisesRegex(RuntimeError, "TWILIO_VERIFY_SERVICE_SID"):
            validate_provider()
        settings.OTP_PROVIDER = "console"
        settings.APP_ENV = "production"
        with self.assertRaisesRegex(RuntimeError, "TWILIO_VERIFY_SERVICE_SID"):
            validate_provider()

    def test_nonlocal_modes_use_verify_with_old_console_setting(self):
        settings.OTP_PROVIDER = "console"
        for mode in ("development", "production"):
            with self.subTest(mode=mode):
                settings.APP_ENV = mode
                self.assertEqual(settings.otp_provider, "twilio_verify")
                self.assertFalse(settings.debug_enabled)
