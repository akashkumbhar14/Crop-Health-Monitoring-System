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

    async def store_readings(self, field_id, version, readings, checked_at):
        return await self.fields.find_one_and_update(
            self._query(field_id, version),
            {"$set": {"readings": readings, "checked_at": checked_at}},
            return_document=ReturnDocument.AFTER,
        )

    async def save_boundary(self, field_id, payload, area):
        query = self._query(field_id, payload.version)
        changes = {"boundary": payload.points, "mapped_acres": area, "alerts": payload.alerts}
        previous = await self.fields.find_one(query, {"boundary": 1})
        if not previous or previous.get("boundary") != [list(point) for point in payload.points]:
            changes.update(readings=[], checked_at=None)
        return await self.fields.find_one_and_update(
            query, {"$set": changes, "$inc": {"version": 1}}, return_document=ReturnDocument.AFTER)
