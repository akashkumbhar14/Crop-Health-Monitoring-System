"""Offline rehearsal only. Reads uncompressed mongodump BSON, never connects to MongoDB."""
from collections import Counter
from pathlib import Path

from bson import ObjectId, decode_file_iter


def rehearse(farmers, orders):
    owners = {row["_id"] for row in farmers if isinstance(row["_id"], ObjectId)}
    issues = Counter()
    changes = {}
    seen = set()
    before = Counter()
    after = Counter()
    types = Counter()
    for order in orders:
        owner = order.get("farmer_id")
        types[type(owner).__name__] += 1
        if isinstance(owner, ObjectId):
            canonical = owner
        elif isinstance(owner, str) and ObjectId.is_valid(owner) and owner == owner.lower():
            canonical = ObjectId(owner)
        else:
            issues["invalid_owner"] += 1
            continue
        if canonical not in owners:
            issues["missing_farmer"] += 1
        request = order.get("request_id")
        if not isinstance(request, str) or not request:
            issues["invalid_request"] += 1
            continue
        key = (canonical, request)
        if key in seen:
            issues["duplicate_checkout"] += 1
        seen.add(key)
        before[str(owner)] += 1
        if owner != canonical:
            changes[order["_id"]] = (owner, canonical)
        after[str(canonical)] += 1
    if before != after:
        issues["count_mismatch"] += 1
    return {"types": dict(types), "issues": dict(issues), "owners": len(before),
            "candidates": len(changes)}, {} if issues else changes


if __name__ == "__main__":
    import argparse
    import json

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    folder = parser.parse_args().directory
    with (folder / "farmers.bson").open("rb") as farmers, (folder / "orders.bson").open("rb") as orders:
        report, _ = rehearse(decode_file_iter(farmers), decode_file_iter(orders))
    print(json.dumps(report))
    raise SystemExit(1 if report["issues"] else 0)
