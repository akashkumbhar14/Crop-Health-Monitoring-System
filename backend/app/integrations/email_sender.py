"""Invoke the local Nodemailer worker without exposing codes on the command line."""
import asyncio
import json
import logging
import os
from pathlib import Path
import subprocess

from app.config import settings
from app.core.otp import DeliveryUnavailable

logger = logging.getLogger(__name__)
WORKER = Path(__file__).resolve().parents[3] / "workers" / "mail" / "send-login.js"


def mail_environment():
    mode = settings.EMAIL_OTP_TRANSPORT
    keys = {
        "smtp": ("SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "MAIL_FROM"),
        "gmail_api": ("GMAIL_USER", "GMAIL_CLIENT_ID", "GMAIL_CLIENT_SECRET", "GMAIL_REFRESH_TOKEN"),
    }.get(mode)
    if not keys or not all(str(getattr(settings, k)).strip() for k in keys):
        logger.error("Email disabled or configuration incomplete for %s", mode)
        raise DeliveryUnavailable
    env = {k: os.environ[k] for k in ("PATH", "SystemRoot", "SYSTEMROOT", "NODE_EXTRA_CA_CERTS") if k in os.environ}
    env.update({key: str(getattr(settings, key)).strip() for key in keys})
    env["EMAIL_OTP_TRANSPORT"] = mode
    if mode == "gmail_api":
        env["MAIL_FROM"] = env["GMAIL_USER"]
    return env


async def send_code(email, code, language, purpose="login"):
    env = mail_environment()
    try:
        await asyncio.to_thread(
            subprocess.run, ["node", str(WORKER)], env=env, timeout=20, check=True,
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            input=json.dumps({"email": email, "code": code, "language": language, "purpose": purpose}).encode())
    except subprocess.CalledProcessError as exc:
        reason = {11: "authentication", 12: "SMTP network or TLS", 13: "DNS",
                  14: "address rejected", 15: "message rejected", 16: "worker configuration",
                  17: "Google OAuth rejected credentials", 18: "Gmail API permissions or API disabled",
                  19: "Google quota", 20: "Gmail API network or provider error"}
        logger.error("Email failed (%s), transport %s", reason.get(exc.returncode, "check Node and npm dependencies"), settings.EMAIL_OTP_TRANSPORT)
        raise DeliveryUnavailable from None
    except subprocess.TimeoutExpired:
        logger.error("Email timed out using %s.", settings.EMAIL_OTP_TRANSPORT)
        raise DeliveryUnavailable from None
    except (OSError, subprocess.SubprocessError):
        logger.error("Cannot run Nodemailer worker. Check Node installation.")
        raise DeliveryUnavailable from None


async def notify_password_change(email, language):
    try:
        await send_code(email, None, language, "changed")
    except DeliveryUnavailable:
        logging.getLogger(__name__).warning("Password notification delivery unavailable")
