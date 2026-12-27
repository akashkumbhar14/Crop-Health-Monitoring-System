from datetime import datetime, timedelta, timezone
from unittest import TestCase
from unittest.mock import patch

from fastapi.testclient import TestClient
from app.config import settings
from app.core.otp import DeliveryUnavailable
from app.db.mongodb import get_db
from preview import preview_app


class EmailLoginTests(TestCase):
    def setUp(self):
        # Use isolated collections, then exercise the actual hosted delivery branch with a fake sender.
        app = self.enterContext(preview_app())
        self.client = self.enterContext(TestClient(app))
        self.enterContext(patch.multiple(settings, APP_ENV="production", OTP_PROVIDER="disabled",
                                         EMAIL_OTP_TRANSPORT="smtp"))
        self.sender = self.enterContext(patch("app.core.email_otp.send_code"))
        self.changed = self.enterContext(patch("app.integrations.email_sender.send_code"))
        self.db = get_db().data
        self.email = "example@example.com"

    def post(self, endpoint, **payload):
        return self.client.post("/api/v1/auth/" + endpoint, json=payload)

    def test_failed_login_delivery_can_retry_but_success_is_throttled(self):
        self.sender.side_effect = [DeliveryUnavailable(), None]
        for expected in (503, 200, 429):
            self.assertEqual(self.post("send-otp", email=self.email).status_code, expected)
        self.assertEqual(self.sender.await_count, 2)

    def test_multiple_accounts_normalization_and_replay(self):
        for addr in [self.email, "other@example.org"]:
            self.assertEqual(self.post("send-otp", email=addr.upper(), language="marathi").status_code, 200)
            self.sender.assert_awaited_with(addr, "123456", "marathi")
            self.assertEqual(self.post("send-otp", email=addr).status_code, 429)
            row = self.db.email_codes.find_one({"email": addr})
            self.assertNotIn("otp", row)
            self.assertNotEqual(row["digest"], "123456")
            result = self.post("verify-otp", email=addr, otp="123456")
            self.assertTrue(result.json()["is_new_farmer"])
            self.assertEqual(self.post("verify-otp", email=addr, otp="123456").status_code, 400)
            self.client.headers["Authorization"] = "Bearer " + result.json()["access_token"]
            self.assertEqual(self.post("complete-profile", email="wrong@example.com", name="Demo").status_code, 403)
            profile = self.post("complete-profile", email=addr, name="Demo").json()
            self.assertEqual(profile["email"], addr)
            self.assertIsNone(profile["phone"])
        self.assertEqual(self.db.farmers.count_documents({}), 2)
        self.db.email_codes.delete_many({})
        self.post("send-otp", email=self.email)
        self.assertFalse(self.post("verify-otp", email=self.email, otp="123456").json()["is_new_farmer"])

    def test_expired_and_exhausted(self):
        self.post("send-otp", email=self.email)
        self.db.email_codes.update_one({}, {"$set": {"created_at": datetime.now(timezone.utc) - timedelta(minutes=6)}})
        self.assertEqual(self.post("verify-otp", email=self.email, otp="123456").status_code, 400)
        self.post("send-otp", email=self.email)
        for _ in range(5):
            self.assertEqual(self.post("verify-otp", email=self.email, otp="000000").status_code, 400)
        self.assertEqual(self.post("verify-otp", email=self.email, otp="123456").status_code, 400)

    def test_invalid_identity_and_failed_send(self):
        for body in [{}, {"email": "wrong"}, {"phone": "+919000000001", "email": self.email}]:
            self.assertEqual(self.post("send-otp", **body).status_code, 422)
        self.sender.assert_not_awaited()
        self.sender.side_effect = DeliveryUnavailable
        self.assertEqual(self.post("send-otp", email=self.email).status_code, 503)
        self.assertEqual(self.post("verify-otp", email=self.email, otp="123456").status_code, 400)

    def test_password_setup_reset_and_session_revocation(self):
        address = {"email": self.email}
        old, new = "maple garden 111", "strong rice 222"
        self.post("send-otp", **address)
        tokens = self.post("verify-otp", otp="123456", **address).json()
        self.client.headers["Authorization"] = "Bearer " + tokens["access_token"]
        profile = self.post("complete-profile", name="Test", password=old, **address)
        self.assertEqual(profile.status_code, 200, profile.text)
        self.assertNotIn("password", profile.text)
        self.assertNotIn(old, str(self.db.farmers.find_one()))
        self.assertEqual(self.post("complete-profile", name="Test", password=new, **address).status_code, 400)
        self.assertEqual(self.post("password-login", password=old, **address).status_code, 200)
        self.assertEqual(self.post("password-login", password=new, **address).status_code, 401)
        self.db.email_codes.delete_many({})
        self.post("send-otp", **address)
        self.assertEqual(self.post("reset-password", otp="123456", password=new, **address).status_code, 400)
        self.db.email_codes.delete_many({})
        self.assertEqual(self.post("forgot-password", **address).status_code, 200)
        self.sender.assert_awaited_with(self.email, "123456", "english", "reset")
        self.assertEqual(self.post("verify-otp", otp="123456", **address).status_code, 400)
        self.assertEqual(self.post("reset-password", otp="123456", password=new, **address).status_code, 200)
        self.assertEqual(self.post("reset-password", otp="123456", password=old, **address).status_code, 400)
        self.changed.assert_awaited_with(self.email, None, "english", "changed")
        self.assertEqual(self.client.get("/api/v1/auth/me").status_code, 401)
        self.assertEqual(self.post("refresh", refresh_token=tokens["refresh_token"]).status_code, 401)
        self.assertEqual(self.post("password-login", password=old, **address).status_code, 401)
        fresh = self.post("password-login", password=new, **address).json()
        self.assertEqual(tokens["farmer_id"], fresh["farmer_id"])
        self.assertEqual(self.post("refresh", refresh_token=fresh["refresh_token"]).status_code, 200)

    def test_no_signup_via_reset_or_password_leak(self):
        self.assertEqual(self.post("forgot-password", email=self.email).status_code, 200)
        self.sender.assert_not_called()
        result = self.post("reset-password", email=self.email, otp="123456", password="tiny-secret")
        self.assertEqual(result.status_code, 422)
        self.assertNotIn("tiny-secret", result.text)
        self.assertEqual(self.post("reset-password", email=self.email, otp="123456",
                                   password="longer than minimum").status_code, 400)
        self.assertEqual(self.db.farmers.count_documents({}), 0)

    def test_password_throttle(self):
        with patch("app.core.passwords._hasher.verify", return_value=False):
            for _ in range(8):
                self.assertEqual(self.post("password-login", email=self.email, password="wrong").status_code, 401)
            self.assertEqual(self.post("password-login", email=self.email, password="wrong").status_code, 429)
