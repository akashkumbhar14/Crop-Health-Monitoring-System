"""Use separate Mongo collections for NDVI jobs and daily email jobs."""
from datetime import timedelta, timezone
from uuid import uuid4

from pymongo import ReturnDocument


IST = timezone(timedelta(hours=5, minutes=30))
RETRY_MINUTES = (1, 5, 15, 60)


def reporting_day(now):
    if now.utcoffset() is None:
        raise ValueError("Use an aware timestamp")
    local = now.astimezone(IST)
    return local.date().isoformat() if local.hour >= 10 else None


class DailyQueue:
    def __init__(self, collection):
        self.jobs = collection

    async def enqueue(self, subject_id, now):
        day = reporting_day(now)
        if not day:
            return False
        result = await self.jobs.update_one(
            {"_id": f"{day}:{subject_id}"},
            {"$setOnInsert": {"subject_id": subject_id, "day": day, "state": "pending",
                              "due": now, "attempts": 0}}, upsert=True)
        return result.upserted_id is not None

    async def claim(self, now):
        # A crashed worker cannot hold a job forever. Exhausted leases require review.
        await self.jobs.update_many(
            {"state": "running", "due": {"$lte": now}, "attempts": {"$gt": len(RETRY_MINUTES)}},
            {"$set": {"state": "dead"}, "$unset": {"lease": ""}})
        return await self.jobs.find_one_and_update(
            {"state": {"$in": ["pending", "running"]}, "due": {"$lte": now},
             "attempts": {"$lte": len(RETRY_MINUTES)}},
            {"$set": {"state": "running", "lease": uuid4().hex, "due": now + timedelta(minutes=5)},
             "$inc": {"attempts": 1}},
            sort=[("due", 1), ("_id", 1)], return_document=ReturnDocument.AFTER)

    async def finish(self, job, now, *, success, retryable=False):
        changes = {"state": "done" if success else "dead", "finished_at": now}
        if not success and retryable and job["attempts"] <= len(RETRY_MINUTES):
            delay = RETRY_MINUTES[job["attempts"] - 1]
            changes = {"state": "pending", "due": now + timedelta(minutes=delay)}
        result = await self.jobs.update_one(
            {"_id": job["_id"], "state": "running", "lease": job["lease"]},
            {"$set": changes, "$unset": {"lease": ""}})
        return result.modified_count == 1
