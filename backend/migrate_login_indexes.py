"""One-time migration for the legacy unique phone index. Defaults to read-only."""
import argparse
import asyncio

from motor.motor_asyncio import AsyncIOMotorClient
from app.config import settings
from app.db.mongodb import ensure_login_indexes


async def migrate(farmers, apply=False):
    indexes = await farmers.index_information()
    legacy = indexes.get("phone_1")
    if not legacy:
        return "No legacy phone_1 index."
    if (legacy.get("key") != [("phone", 1)] or not legacy.get("unique")
            or any(key in legacy for key in ("partialFilterExpression", "sparse", "collation"))):
        raise RuntimeError("Unexpected legacy index. Review manually.")
    for field in ("email", "phone"):
        invalid = await farmers.count_documents({field: {"$exists": True, "$not": {"$type": "string"}}})
        if invalid:
            raise RuntimeError(f"Review {field} values before migrating.")
        duplicates = await farmers.aggregate([
            {"$match": {field: {"$type": "string"}}},
            {"$group": {"_id": {"$toLower": "$" + field}, "n": {"$sum": 1}}},
            {"$match": {"n": {"$gt": 1}}}, {"$limit": 1},
        ]).to_list(length=1)
        if duplicates:
            raise RuntimeError(f"Duplicate {field} values need review.")
    if not apply:
        return "Ready to replace phone_1. Re-run with --apply during maintenance."
    await ensure_login_indexes(farmers)
    current = await farmers.index_information()
    for field in ("phone", "email"):
        spec = current.get(f"unique_{field}_string", {})
        if (not spec.get("unique") or spec.get("key") != [(field, 1)]
                or spec.get("partialFilterExpression") != {field: {"$type": "string"}}):
            raise RuntimeError(f"Cannot verify replacement {field} index.")
    if current.get("phone_1") != legacy:
        raise RuntimeError("Legacy index changed concurrently.")
    await farmers.drop_index("phone_1")
    return "Verified both replacement indexes and removed phone_1."


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    client = AsyncIOMotorClient(settings.MONGODB_URL, serverSelectionTimeoutMS=6000)
    try:
        db = client[settings.MONGODB_DB_NAME]
        print(db.name, await migrate(db.farmers, apply=args.apply))
    finally:
        client.close()


if __name__ == "__main__":
    asyncio.run(main())
