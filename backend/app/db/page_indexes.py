"""Compare page query plans on an isolated MongoDB restore. Never runs at startup."""
from bson import ObjectId
from pymongo import MongoClient


def cases(owner, farm):
    mine = {"farmer_id": owner}
    scans = {**mine, "result.disease.name": {"$exists": True}}
    yield "farms", mine, ["farmer_id"], "name_key", 1
    yield "orders", {"farmer_id": {"$in": [owner, str(owner)]}}, ["farmer_id"], "created_at", -1
    yield "disease_detections", scans, ["farmer_id"], "detected_at", -1
    yield "disease_detections", {**scans, "farm_id": farm}, ["farmer_id", "farm_id"], "detected_at", -1
    for field in ("status", "farmer_id"):
        yield "questions", {"$or": [mine, {"status": "published"}]}, [field], "created_at", -1


def compare(db, owner, farm, install=False):
    queries = list(cases(owner, farm))
    if install:
        for name, _, prefix, key, direction in queries:
            db[name].create_index([(field, 1) for field in prefix] + [(key, direction), ("_id", direction)])
    for name, query, prefix, key, direction in queries:
        if name == "questions" and prefix == ["status"]:
            continue  # Both branches use the same combined query.
        command = {"find": name, "filter": query, "sort": {key: direction, "_id": direction}, "limit": 21}
        stats = db.command("explain", command, verbosity="executionStats")["executionStats"]
        print(name, prefix, {k: stats[k] for k in ("nReturned", "totalKeysExamined", "totalDocsExamined")})


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("owner", type=ObjectId)
    parser.add_argument("farm", type=ObjectId)
    parser.add_argument("--install-candidates", action="store_true")
    args = parser.parse_args()
    with MongoClient("mongodb://127.0.0.1:27017", serverSelectionTimeoutMS=3000) as client:
        compare(client.agroassist_restore, args.owner, args.farm, args.install_candidates)
