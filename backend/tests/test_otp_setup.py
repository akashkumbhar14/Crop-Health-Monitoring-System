import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import mongomock
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1.routes.auth_routes import router
from app.config import settings
from app.core.otp import OTP_TTL_SECONDS, validate_provider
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

    def test_formatted_indian_number_and_provider_restriction(self):
        error = RuntimeError("recipient restricted")
        error.code = 21608
        self.send.side_effect = error
        response = self.client.post("/send-otp", json={"phone": "+91 98765-43210"})
        self.assertEqual(response.status_code, 403)
        self.send.assert_called_once_with(to=self.phone, channel="sms")
        self.assertEqual(self.verify().status_code, 400)

    def request_code(self):
        return self.client.post("/send-otp", json={"phone": self.phone})

    def verify(self):
        return self.client.post("/verify-otp", json={"phone": self.phone, "otp": "012345"})

    def test_disabled_provider_starts_without_twilio_and_blocks_login(self):
        with patch.multiple(settings, APP_ENV="production", OTP_PROVIDER="disabled",
                            TWILIO_ACCOUNT_SID="", TWILIO_AUTH_TOKEN="",
                            TWILIO_VERIFY_SERVICE_SID=""):
            validate_provider()
            self.assertEqual(self.request_code().status_code, 503)
            self.assertEqual(self.verify().status_code, 503)
            self.assertEqual(self.records.count_documents({}), 0)
            self.send.assert_not_called()
            self.check.assert_not_called()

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

    def test_local_signup_profile_and_refresh(self):
        settings.APP_ENV = "local"
        with self.assertLogs("app.core.otp", level="WARNING") as logs:
            self.assertEqual(self.request_code().status_code, 200)
        code = logs.records[0].args[-1]
        self.assertEqual(self.request_code().status_code, 429)
        body = {"phone": self.phone, "otp": code}
        wrong = "000000" if code != "000000" else "111111"
        self.assertEqual(self.client.post("/verify-otp", json={**body, "otp": wrong}).status_code, 400)
        response = self.client.post("/verify-otp", json=body)
        self.assertEqual(response.status_code, 200)
        tokens = response.json()
        self.assertTrue(tokens["is_new_farmer"])
        self.assertEqual(self.client.post("/verify-otp", json=body).status_code, 400)
        headers = {"Authorization": "Bearer " + tokens["access_token"]}
        profile = self.client.post("/complete-profile", headers=headers,
                                   json={"phone": self.phone, "name": "Demo Farmer"})
        self.assertEqual(profile.status_code, 200)
        self.assertTrue(profile.json()["is_profile_complete"])
        self.assertEqual(self.client.post("/refresh", json={
            "refresh_token": tokens["access_token"]}).status_code, 401)
        self.assertEqual(self.client.get("/me", headers={
            "Authorization": "Bearer " + tokens["refresh_token"]}).status_code, 401)
        refreshed = self.client.post("/refresh", json={"refresh_token": tokens["refresh_token"]})
        self.assertEqual(refreshed.status_code, 200)
        me = self.client.get("/me", headers={
            "Authorization": "Bearer " + refreshed.json()["access_token"]})
        self.assertEqual(me.json()["id"], tokens["farmer_id"])
        self.assertEqual(me.json()["name"], "Demo Farmer")
        self.send.assert_not_called()
        self.check.assert_not_called()

    def test_local_expiry_and_resend(self):
        settings.APP_ENV = "local"
        with patch("app.core.otp.secrets.randbelow", side_effect=[12345, 654321]), \
                patch("app.core.otp.logger.warning"):
            self.assertEqual(self.request_code().status_code, 200)
            expired = datetime.now(timezone.utc) - timedelta(seconds=OTP_TTL_SECONDS + 1)
            self.records.update_one({"phone": self.phone}, {"$set": {"created_at": expired}})
            self.assertEqual(self.verify().status_code, 400)
            self.assertEqual(self.request_code().status_code, 200)
            self.assertEqual(self.verify().status_code, 400)
            self.assertEqual(self.client.post("/verify-otp", json={
                "phone": self.phone, "otp": "654321"}).status_code, 200)

    def test_mock_verification_outage_never_signs_in(self):
        self.assertEqual(self.request_code().status_code, 200)
        self.check.side_effect = RuntimeError("mock verification outage")
        self.assertEqual(self.verify().status_code, 503)
        self.assertFalse(self.records.find_one()["verified"])

    def test_nonlocal_modes_use_verify_with_old_console_setting(self):
        settings.OTP_PROVIDER = "console"
        for mode in ("development", "production"):
            with self.subTest(mode=mode):
                settings.APP_ENV = mode
                self.assertEqual(settings.otp_provider, "twilio_verify")
                self.assertFalse(settings.debug_enabled)
