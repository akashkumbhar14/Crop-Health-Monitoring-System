"""Run one daily report pass from an external scheduler. Delivery requires --send."""
import argparse
import asyncio
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import os
import subprocess

from motor.motor_asyncio import AsyncIOMotorClient
from app.config import settings
from app.jobs.queue import DailyQueue
from app.repositories.farms import FarmRepository
from app.services.monitoring import refresh_field

WORKER = Path(__file__).resolve().parents[3] / "workers" / "mail" / "send-digest.js"


def contact(farmer):
    if farmer.get("email") and farmer.get("email_verified"):
        return "email", farmer["email"]
    # Phone accounts are created after successful phone OTP verification.
    if farmer.get("phone"):
        return "sms", farmer["phone"]
    return None


def report_rows(farms, now=None):
    """Compare the same 30 complete UTC days and thousandths as mobile alerts."""
    end = (now or datetime.now(timezone.utc)).astimezone(timezone.utc).date()
    start = (end - timedelta(days=30)).isoformat()
    stop = end.isoformat()
    rows = []
    for farm in farms:
        by_date = {r["date"]: r for r in farm.get("readings") or []
                   if start <= r["date"] < stop}
        recent = [by_date[d] for d in sorted(by_date, reverse=True)[:2]]
        trend, declined = "unknown", None
        if len(recent) == 2:
            change = round(recent[0]["ndvi"] * 1000) - round(recent[1]["ndvi"] * 1000)
            declined = change <= -150
            trend = "declining" if declined else "improving" if change >= 150 else "stable"
        rows.append({"name": farm["name"], "reading": recent[0] if recent else None,
                     "declined": declined, "trend": trend})
    return rows


def format_report(rows, language):
    result = subprocess.run(["node", str(WORKER)], input=json.dumps(
        {"farms": rows, "language": language}, default=str).encode(),
        capture_output=True, timeout=20, check=True)
    return json.loads(result.stdout)


async def deliver(channel, address, report):
    if channel == "email":
        from app.integrations.email_sender import mail_environment
        env = mail_environment()
        result = await asyncio.to_thread(subprocess.run, ["node", str(WORKER), "--send"],
            input=json.dumps(dict(report, to=address), default=str).encode(), env=env, timeout=30,
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if result.returncode:
            raise RuntimeError("Email delivery failed")
    else:
        if not all((settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN, settings.TWILIO_PHONE_NUMBER)):
            raise RuntimeError("SMS configuration missing")
        from app.core.otp import _client
        message = await asyncio.to_thread(_client().messages.create, to=address,
                                from_=settings.TWILIO_PHONE_NUMBER, body=report["text"])
        if message.status in {"failed", "undelivered", "canceled"}:
            raise RuntimeError("SMS delivery failed")


async def run(db, send=False, now=None):
    now = now or datetime.now(timezone.utc)
    queue = DailyQueue(db.daily_report_jobs)
    owners = set()
    async for farm in db.farms.find({"alerts": True}, {"farmer_id": 1}):
        owners.add(farm["farmer_id"])
    eligible = []
    for owner in owners:
        farmer = await db.farmers.find_one({"_id": owner, "is_active": {"$ne": False}})
        if farmer and contact(farmer):
            eligible.append(owner)
    if not send:
        return {"mode": "preview", "eligible_accounts": len(eligible)}
    await db.daily_report_jobs.create_index([("state", 1), ("due", 1)])
    for owner in eligible:
        await queue.enqueue(owner, now)
    counts = {"sent": 0, "failed_or_retrying": 0, "skipped": 0}
    while job := await queue.claim(datetime.now(timezone.utc)):
        try:
            owner = job["subject_id"]
            farmer = await db.farmers.find_one({"_id": owner, "is_active": {"$ne": False}})
            target = contact(farmer) if farmer else None
            if not target:
                await queue.finish(job, datetime.now(timezone.utc), success=True)
                counts["skipped"] += 1
                continue
            farms = []
            repo = FarmRepository(db, owner)
            async for farm in db.farms.find({"farmer_id": owner, "alerts": True}):
                # Renew the lease before each slow satellite request.
                lease = await db.daily_report_jobs.update_one(
                    {"_id": job["_id"], "lease": job["lease"]},
                    {"$set": {"due": datetime.now(timezone.utc) + timedelta(minutes=5)}})
                if not lease.matched_count:
                    raise RuntimeError("Lease lost")
                updated = await refresh_field(repo, farm["_id"])
                if updated:
                    farms.append(updated)
            if not farms:
                await queue.finish(job, datetime.now(timezone.utc), success=True)
                counts["skipped"] += 1
                continue
            rows = report_rows(farms, now)
            language = farmer.get("language", "english")
            report = {"farms": rows, "language": language}
            if target[0] == "sms":
                report = await asyncio.to_thread(format_report, rows, language)
            await deliver(*target, report)
            await queue.finish(job, datetime.now(timezone.utc), success=True)
            counts["sent"] += 1
        except Exception:
            # Provider responses and contact details must never enter logs.
            await queue.finish(job, datetime.now(timezone.utc), success=False, retryable=True)
            counts["failed_or_retrying"] += 1
    return counts


async def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--send", action="store_true", help="Enable real delivery")
    args = parser.parse_args()
    if args.send and (settings.is_local or os.getenv("DAILY_REPORTS_ENABLED") != "true"):
        parser.error("Real delivery requires a non-local environment and DAILY_REPORTS_ENABLED=true")
    client = AsyncIOMotorClient(settings.MONGODB_URL, serverSelectionTimeoutMS=5000, tz_aware=True)
    try:
        print(json.dumps(await run(client[settings.MONGODB_DB_NAME], args.send)))
    finally:
        client.close()


if __name__ == "__main__":
    asyncio.run(main())
