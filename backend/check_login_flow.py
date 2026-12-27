"""Opt-in MongoDB integration check. Only writes to newly created test collections."""
import argparse
import secrets
import time
from contextlib import asynccontextmanager
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient
from motor.motor_asyncio import AsyncIOMotorClient

from app.api.v1.routes.auth_routes import router
from app.config import settings
from app.db.mongodb import ensure_login_indexes, get_db
from app.integrations.email_sender import send_code
from app.schemas.farmer_schema import ForgotPasswordRequest


@asynccontextmanager
async def isolated_mongo(app):
    client = AsyncIOMotorClient(settings.MONGODB_URL, serverSelectionTimeoutMS=6000)
    database = client[settings.MONGODB_DB_NAME]
    prefix = "check_auth_" + uuid4().hex + "_"
    created = {}
    try:
        for name in ("farmers", "email_codes", "email_limits", "otp_store"):
            created[name] = await database.create_collection(prefix + name)
        db = SimpleNamespace(**created)
        await ensure_login_indexes(db.farmers)
        await db.email_codes.create_index("email", unique=True)
        await db.otp_store.create_index("phone", unique=True)
        app.dependency_overrides[get_db] = lambda: db
        yield
    finally:
        for collection in created.values():
            await collection.drop()
        client.close()


def run(recipient):
    app = FastAPI(lifespan=isolated_mongo)
    app.include_router(router)
    codes = {}
    delivered = []
    email = recipient or "module1@example.com"

    async def test_sender(to, code, language, purpose="login"):
        assert to == email
        if recipient:
            await send_code(to, code, language, purpose)
        delivered.append(purpose)
        codes[purpose] = code
        print("SMTP accepted" if recipient else "Simulated email", purpose, flush=True)

    # Separate signing secret prevents test tokens from accessing real accounts.
    with (
        patch.multiple(settings, APP_ENV="development", SECRET_KEY=secrets.token_urlsafe(48),
                       EMAIL_OTP_TRANSPORT="smtp", OTP_PROVIDER="twilio_verify",
                       TWILIO_ACCOUNT_SID="test", TWILIO_AUTH_TOKEN="test", TWILIO_VERIFY_SERVICE_SID="test"),
        patch("app.core.email_otp.send_code", test_sender),
        patch("app.integrations.email_sender.send_code", test_sender),
        patch("app.core.otp._verify_service") as sms,
        TestClient(app) as client,
    ):
        def post(path, status=200, **body):
            response = client.post("/" + path, json=body)
            assert response.status_code == status, (path, response.status_code, status)
            return response.json()

        def profile(token, status=200):
            client.headers["Authorization"] = "Bearer " + token
            response = client.get("/me")
            assert response.status_code == status, ("me", response.status_code)
            return response.json()

        old, new = secrets.token_urlsafe(24), secrets.token_urlsafe(24)
        started = time.monotonic()
        post("send-otp", email=email.upper())
        post("send-otp", 429, email=email)
        first = post("verify-otp", email=email, otp=codes["login"])
        assert first["is_new_farmer"]
        post("verify-otp", 400, email=email, otp=codes["login"])
        assert profile(first["access_token"])["email"] == email
        onboard = post("complete-profile", email=email, name="Module Test", password=old)
        assert onboard["is_profile_complete"] and "password_hash" not in onboard
        post("password-login", 401, email=email, password=new)
        login = post("password-login", email=email, password=old)
        assert login["farmer_id"] == first["farmer_id"]
        assert profile(login["access_token"])["name"] == "Module Test"
        post("refresh", refresh_token=login["refresh_token"])
        print("PASS email verification, registration, profile, password login, refresh and replay protection", flush=True)

        sms.return_value.verifications.create.return_value = SimpleNamespace(status="pending", sid="VE-test")
        sms.return_value.verification_checks.create.return_value = SimpleNamespace(status="approved")
        post("send-otp", phone="+91 90000 00001")
        mobile = post("verify-otp", phone="9000000001", otp="123456")
        assert mobile["is_new_farmer"]
        assert profile(mobile["access_token"])["phone"] == "+919000000001"
        assert post("complete-profile", phone="9000000001", name="Mobile Test")["is_profile_complete"]
        print("PASS phone registration using simulated Twilio, waiting for real resend cooldown", flush=True)
        time.sleep(max(0, 61 - (time.monotonic() - started)))
        post("send-otp", phone="9000000001")
        returning = post("verify-otp", phone="9000000001", otp="123456")
        assert not returning["is_new_farmer"] and returning["farmer_id"] == mobile["farmer_id"]
        print("PASS returning mobile login", flush=True)

        post("forgot-password", email=email)
        post("verify-otp", 400, email=email, otp=codes["reset"])
        post("reset-password", email=email, otp=codes["reset"], password=new)
        post("reset-password", 400, email=email, otp=codes["reset"], password=old)
        post("password-login", 401, email=email, password=old)
        profile(first["access_token"], 401)
        post("refresh", 401, refresh_token=login["refresh_token"])
        fresh = post("password-login", email=email, password=new)
        assert profile(fresh["access_token"])["id"] == first["farmer_id"]
        assert profile(returning["access_token"])["name"] == "Mobile Test"
        assert delivered == ["login", "reset", "changed"]
        print("PASS reset code isolation, password change, notification, old session rejection and fresh login", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--send-to", help="Send two real codes and one change notification to a test inbox")
    args = parser.parse_args()
    run(ForgotPasswordRequest(email=args.send_to).email if args.send_to else None)
    print("Test collections removed.")
