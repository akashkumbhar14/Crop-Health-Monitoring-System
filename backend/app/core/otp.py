import asyncio
import hmac
import logging
import secrets
from datetime import datetime, timedelta, timezone

from bson import ObjectId
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.config import settings
from app.core.sms_messages import sms_code

logger = logging.getLogger(__name__)
OTP_TTL_SECONDS = 600
OTP_MAX_ATTEMPTS = 5
OTP_RESEND_SECONDS = 30


class ResendTooSoon(Exception):
    pass


class RecipientUnavailable(Exception):
    pass


class DeliveryUnavailable(Exception):
    pass


def validate_provider():
    if settings.otp_provider in ("console", "disabled"):
        return
    extra = "TWILIO_VERIFY_SERVICE_SID" if settings.otp_provider == "twilio_verify" else "TWILIO_PHONE_NUMBER"
    missing = [name for name in ("TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", extra)
               if not getattr(settings, name).strip()]
    if missing:
        raise RuntimeError("Missing OTP configuration: " + ", ".join(missing))


def _client():
    from twilio.rest import Client
    from twilio.http.http_client import TwilioHttpClient
    return Client(settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN,
                  http_client=TwilioHttpClient(timeout=12))


def _verify_service():
    return _client().verify.v2.services(settings.TWILIO_VERIFY_SERVICE_SID)


def _digest(phone, challenge, otp):
    message = f"otp:{phone}:{challenge}:{otp}".encode()
    return hmac.digest(settings.SECRET_KEY.encode(), message, "sha256").hex()


async def store_otp(db, phone, otp, *, throttle=False):
    """Reserve one issuance per phone. The unique phone index serializes resends."""
    now = datetime.now(timezone.utc)
    challenge = ObjectId()
    query = {"phone": phone}
    if throttle:
        query["created_at"] = {"$lte": now - timedelta(seconds=OTP_RESEND_SECONDS)}
    record = {
        "phone": phone, "challenge_id": challenge, "provider": settings.otp_provider,
        "created_at": now, "attempts": 0, "verified": False, "ready": not throttle,
        "digest": _digest(phone, challenge, otp) if otp else None,
        "verification_sid": None,
    }
    try:
        await db.otp_store.update_one(query, {"$set": record, "$unset": {"otp": ""}}, upsert=True)
    except DuplicateKeyError as exc:
        raise ResendTooSoon from exc
    return challenge


async def request_otp(db, phone, language="english"):
    if settings.otp_provider == "disabled":
        raise DeliveryUnavailable
    validate_provider()
    provider = settings.otp_provider
    otp = None if provider == "twilio_verify" else f"{secrets.randbelow(1000000):06d}"
    challenge = await store_otp(db, phone, otp, throttle=True)
    issuance = {"phone": phone, "challenge_id": challenge}
    sid = None
    try:
        if provider == "console":
            logger.warning("Local OTP for number ending %s: %s", phone[-4:], otp)
        elif provider == "twilio_verify":
            verification = await asyncio.to_thread(
                _verify_service().verifications.create, to=phone, channel="sms"
            )
            if verification.status != "pending" or not verification.sid:
                raise DeliveryUnavailable
            sid = verification.sid
        else:
            message = await asyncio.to_thread(
                _client().messages.create, to=phone, from_=settings.TWILIO_PHONE_NUMBER,
                body=sms_code(otp, language)
            )
            if message.status in {"failed", "undelivered", "canceled"}:
                raise DeliveryUnavailable
    except Exception as exc:
        # Never log provider response bodies, phone numbers or credentials.
        logger.error("OTP delivery unavailable (provider code %s)", getattr(exc, "code", None))
        if getattr(exc, "code", None) in (21211, 21608, 21614):
            raise RecipientUnavailable from None
        raise DeliveryUnavailable from None

    result = await db.otp_store.update_one(
        issuance, {"$set": {"ready": True, "verification_sid": sid}}
    )
    if not result.matched_count:
        raise DeliveryUnavailable


async def verify_otp(db, phone: str, otp: str) -> dict:
    if settings.otp_provider == "disabled":
        raise DeliveryUnavailable
    active = {
        "phone": phone, "provider": settings.otp_provider, "ready": True,
        "verified": False, "attempts": {"$lt": OTP_MAX_ATTEMPTS},
        "created_at": {"$gt": datetime.now(timezone.utc) - timedelta(seconds=OTP_TTL_SECONDS)},
    }
    invalid = {"success": False, "reason": "OTP expired, already used, or out of attempts. Request a new one."}
    record = await db.otp_store.find_one(active, {"challenge_id": 1})
    if not record:
        return invalid
    active["challenge_id"] = record["challenge_id"]
    attempt = await db.otp_store.find_one_and_update(
        active, {"$inc": {"attempts": 1}}, return_document=ReturnDocument.AFTER
    )
    if not attempt:
        return invalid
    if settings.otp_provider == "twilio_verify":
        try:
            check = await asyncio.to_thread(
                _verify_service().verification_checks.create,
                verification_sid=attempt["verification_sid"], code=otp,
            )
            correct = check.status == "approved"
        except Exception as exc:
            if getattr(exc, "status", None) == 404:
                return invalid
            logger.error("OTP check unavailable (provider code %s)", getattr(exc, "code", None))
            raise DeliveryUnavailable from None
    else:
        correct = hmac.compare_digest(attempt["digest"], _digest(phone, attempt["challenge_id"], otp))
    if not correct:
        remaining = OTP_MAX_ATTEMPTS - attempt["attempts"]
        return {"success": False, "reason": f"Incorrect OTP. {remaining} attempts left."}

    # Only one caller may consume this exact issuance, even after a slow remote check.
    del active["attempts"]
    active["created_at"]["$gt"] = datetime.now(timezone.utc) - timedelta(seconds=OTP_TTL_SECONDS)
    consumed = await db.otp_store.find_one_and_update(
        active, {"$set": {"verified": True}, "$unset": {"digest": "", "verification_sid": ""}}
    )
    if not consumed:
        return invalid
    return {"success": True, "reason": "OTP verified successfully."}
