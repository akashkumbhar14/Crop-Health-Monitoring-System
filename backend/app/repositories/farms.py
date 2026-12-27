from pymongo import ReturnDocument
from app.repositories.pagination import read_page


class FarmRepository:
    def __init__(self, db, owner):
        self.fields = db.farms
        self.owner = owner

    def list(self):
        return self.fields.find({"farmer_id": self.owner}).sort("name_key", 1)

    async def page(self, params, render, focus):
        scope = {"farmer_id": self.owner}
        if focus:
            scope["_id"] = {"$ne": focus}
        limit, after = params
        pinned = await self.get(focus) if focus and not after else None
        page = await read_page(self.fields, scope, "name_key", (limit - int(bool(pinned)), after),
                               render, direction=1)
        if pinned:
            page["items"].insert(0, render(pinned))
        return page

    async def create(self, data):
        farm = {**data, "farmer_id": self.owner, "name_key": data["name"].casefold()}
        await self.fields.insert_one(farm)
        return farm

    def _query(self, field_id, version=None):
        query = {"_id": field_id, "farmer_id": self.owner}
        if version is not None:
            query["version"] = version or {"$in": [None, 0]}
        return query

    async def get(self, field_id, projection=None):
        return await self.fields.find_one(self._query(field_id), projection)

    async def claim_refresh(self, field_id, version, token, now, cutoff, expires_at):
        query = self._query(field_id, version)
        # Both conditions must still hold when MongoDB applies the write.
        query["$and"] = [
            {"$or": [{"checked_at": None}, {"checked_at": {"$lte": cutoff}}]},
            {"$or": [{"refresh_claim": None}, {"refresh_claim.expires_at": {"$lte": now}}]},
        ]
        return await self.fields.find_one_and_update(
            query, {"$set": {"refresh_claim": {"token": token, "expires_at": expires_at}}},
            return_document=ReturnDocument.AFTER,
        )

    async def release_refresh(self, field_id, version, token):
        query = self._query(field_id, version)
        query["refresh_claim.token"] = token
        await self.fields.update_one(query, {"$unset": {"refresh_claim": ""}})

    async def store_readings(self, field_id, version, token, readings, checked_at):
        query = self._query(field_id, version)
        query["refresh_claim.token"] = token
        query["refresh_claim.expires_at"] = {"$gt": checked_at}
        return await self.fields.find_one_and_update(
            query,
            {"$set": {"readings": readings, "checked_at": checked_at},
             "$unset": {"refresh_claim": ""}},
            return_document=ReturnDocument.AFTER,
        )

    async def save_boundary(self, field_id, payload, area):
        query = self._query(field_id, payload.version)
        previous = await self.fields.find_one(query, {"boundary": 1, "entered_acres": 1, "area_acres": 1})
        if not previous:
            return None
        entered = payload.entered_acres or previous.get("entered_acres") or previous["area_acres"]
        changes = {"boundary": payload.points, "mapped_acres": area, "area_acres": area,
                   "entered_acres": entered, "alerts": payload.alerts}
        if previous.get("boundary") != [list(point) for point in payload.points]:
            changes.update(readings=[], checked_at=None)
        return await self.fields.find_one_and_update(
            query, {"$set": changes, "$inc": {"version": 1}, "$unset": {"refresh_claim": ""}},
            return_document=ReturnDocument.AFTER)
