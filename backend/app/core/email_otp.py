"""Email codes are independent of Twilio and are never returned by the API."""
import hmac
import logging
import secrets
from datetime import datetime, timedelta, timezone

from bson import ObjectId
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.config import settings
from app.core.otp import DeliveryUnavailable, ResendTooSoon, _digest
from app.integrations.email_sender import send_code


async def request_email(db, email, language, ip, purpose="login"):
    if not settings.is_local and settings.EMAIL_OTP_TRANSPORT == "disabled":
        raise DeliveryUnavailable
    await limit_requests(db, (("ip", ip, 600, 10), ("global", "all", 86400, 100)))
    now = datetime.now(timezone.utc)
    await issue_code(db, email, language, purpose, now)


async def limit_requests(db, limits):
    now = datetime.now(timezone.utc)
    for name, value, seconds, maximum in limits:
        tag = hmac.digest(settings.SECRET_KEY.encode(), value.encode(), "sha256").hex()
        key = f"{name}:{tag}:{int(now.timestamp()) // seconds}"
        limit = await db.email_limits.find_one_and_update(
            {"_id": key}, {"$inc": {"count": 1}, "$setOnInsert": {"expires_at": now + timedelta(seconds=seconds)}},
            upsert=True, return_document=ReturnDocument.AFTER)
        if limit["count"] > maximum:
            raise ResendTooSoon


async def issue_code(db, email, language, purpose, now):
    challenge = ObjectId()
    code = f"{secrets.randbelow(1000000):06d}"
    try:
        await db.email_codes.update_one(
            {"email": email, "created_at": {"$lte": now - timedelta(seconds=60)}},
            {"$set": {"created_at": now, "challenge_id": challenge, "attempts": 0,
                      "ready": False, "purpose": purpose, "digest": _digest(email, challenge, code)}}, upsert=True)
    except DuplicateKeyError as exc:
        raise ResendTooSoon from exc
    if purpose == "reset" and not await db.farmers.find_one(
            {"email": email, "email_verified": True, "is_active": True}, {"_id": 1}):
        return  # Keep the same cooldown and public response for unknown addresses.
    if settings.is_local:
        logging.getLogger(__name__).warning("Local email OTP: %s", code)
    elif purpose == "reset":
        await send_code(email, code, language, purpose)
    else:
        try:
            await send_code(email, code, language)
        except DeliveryUnavailable:
            # Release only the failed login reservation. Keep global/IP limits and
            # the uniform password-reset cooldown for unknown accounts.
            await db.email_codes.update_one(
                {"email": email, "challenge_id": challenge, "ready": False},
                {"$set": {"created_at": now - timedelta(seconds=60)}})
            raise
    result = await db.email_codes.update_one({"email": email, "challenge_id": challenge},
                                             {"$set": {"ready": True}})
    if not result.matched_count:
        raise DeliveryUnavailable


async def verify_email(db, email, code, purpose="login"):
    invalid = {"success": False, "reason": "Incorrect or expired code."}
    if not settings.is_local and settings.EMAIL_OTP_TRANSPORT == "disabled":
        raise DeliveryUnavailable
    query = {"email": email, "purpose": purpose, "ready": True, "attempts": {"$lt": 5},
             "created_at": {"$gt": datetime.now(timezone.utc) - timedelta(minutes=5)}}
    row = await db.email_codes.find_one_and_update(query, {"$inc": {"attempts": 1}},
                                                   return_document=ReturnDocument.AFTER)
    if not row or not hmac.compare_digest(row["digest"], _digest(email, row["challenge_id"], code)):
        return invalid
    consumed = await db.email_codes.find_one_and_update(
        {"email": email, "challenge_id": row["challenge_id"], "ready": True,
         "created_at": {"$gt": datetime.now(timezone.utc) - timedelta(minutes=5)}},
        {"$set": {"ready": False}, "$unset": {"digest": ""}})
    return {"success": True} if consumed else invalid
