"""Seek by the last visible document, never by a client-supplied filter."""
from bson import ObjectId
from fastapi import HTTPException, Query


async def page_params(limit: int = Query(20, ge=1, le=50), after: str | None = None):
    if after is not None and not ObjectId.is_valid(after):
        raise HTTPException(422, "Invalid page cursor")
    return limit, ObjectId(after) if after else None


async def read_page(collection, scope, key, params, render, *, direction=-1, projection=None):
    limit, after = params
    query = scope
    if after is not None:
        last = await collection.find_one({"$and": [scope, {"_id": after}]}, {key: 1})
        if not last:
            raise HTTPException(409, "List changed. Refresh and try again.")
        op = "$gt" if direction == 1 else "$lt"
        value = last.get(key)
        later = {key: {op: value}}
        # Old farms may lack name_key. Mongo sorts missing keys before strings.
        if value is None and direction == 1:
            later = {key: {"$ne": None}}
        query = {"$and": [scope, {"$or": [later, {key: value, "_id": {op: after}}]}]}
    cursor = collection.find(query, projection).sort([(key, direction), ("_id", direction)])
    rows = [row async for row in cursor.limit(limit + 1)]
    return {"items": [render(row) for row in rows[:limit]],
            "next": str(rows[limit - 1]["_id"]) if len(rows) > limit else None}
