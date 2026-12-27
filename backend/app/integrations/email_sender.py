"""Invoke the local Nodemailer worker without exposing codes on the command line."""
import asyncio
import json
import logging
import os
from pathlib import Path
import subprocess

from app.config import settings
from app.core.otp import DeliveryUnavailable

WORKER = Path(__file__).resolve().parents[3] / "workers" / "mail" / "send-login.js"


async def send_code(email, code, language, purpose="login"):
    if not all((settings.SMTP_HOST, settings.SMTP_USER, settings.SMTP_PASS, settings.MAIL_FROM)):
        raise DeliveryUnavailable
    env = {k: os.environ[k] for k in ("PATH", "SystemRoot", "SYSTEMROOT", "NODE_EXTRA_CA_CERTS") if k in os.environ}
    for key in ("MAIL_FROM", "EMAIL_OTP_TRANSPORT",
                "SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS"):
        env[key] = str(getattr(settings, key))
    try:
        await asyncio.to_thread(
            subprocess.run, ["node", str(WORKER)], env=env, timeout=20, check=True,
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            input=json.dumps({"email": email, "code": code, "language": language, "purpose": purpose}).encode())
    except (OSError, subprocess.SubprocessError):
        raise DeliveryUnavailable from None


async def notify_password_change(email, language):
    try:
        await send_code(email, None, language, "changed")
    except DeliveryUnavailable:
        logging.getLogger(__name__).warning("Password notification delivery unavailable")
