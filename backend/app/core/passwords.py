"""Password authentication for verified email accounts."""
import asyncio
import secrets
from passlib.hash import pbkdf2_sha256
from fastapi import HTTPException

from app.core.email_otp import limit_requests
from app.core.otp import ResendTooSoon

_hasher = pbkdf2_sha256.using(rounds=600_000)
_dummy = _hasher.hash(secrets.token_urlsafe(32))


async def hash_password(password):
    value = password.get_secret_value()
    if len(value.strip()) < 12:
        raise HTTPException(422, "Use at least 12 characters.")
    return await asyncio.to_thread(_hasher.hash, value)


async def authenticate(db, email, password, ip):
    try:
        await limit_requests(db, (("login-ip", ip, 600, 30), ("login-email", email, 600, 8)))
    except ResendTooSoon:
        raise HTTPException(429, "Too many requests. Try again later.") from None
    account = await db.farmers.find_one({"email": email, "email_verified": True})
    digest = (account or {}).get("password_hash")
    valid = await asyncio.to_thread(_hasher.verify, password.get_secret_value(), digest or _dummy)
    if not valid or not digest or not account.get("is_active", True):
        raise HTTPException(401, "Incorrect email or password.")
    return account
