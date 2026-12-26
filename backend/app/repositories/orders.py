"""All order access is scoped to the authenticated farmer."""
from bson import ObjectId
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError
from app.repositories.pagination import read_page


class OrderRepository:
    def __init__(self, db, owner):
        self.orders = db.orders
        self.owner = ObjectId(owner)

    def _owned(self):
        # Older checkouts stored the lower-case hex string.
        return {"farmer_id": {"$in": [self.owner, str(self.owner)]}}

    def recent(self):
        return self.orders.find(self._owned()).sort("created_at", -1).limit(50)

    async def page(self, params, render):
        return await read_page(self.orders, self._owned(), "created_at", params, render)

    async def create_once(self, request_id, receipt):
        query = {**self._owned(), "request_id": request_id}
        try:
            return await self.orders.find_one_and_update(
                query,
                {"$setOnInsert": {**receipt, "farmer_id": self.owner}},
                upsert=True, return_document=ReturnDocument.AFTER,
            )
        except DuplicateKeyError:
            # Concurrent upserts can race on the unique owner/request index.
            existing = await self.orders.find_one(query)
            if existing is None:
                raise
            return existing
