import logging
from datetime import datetime, timezone
from bson import ObjectId
from pymongo import ReturnDocument
from motor.motor_asyncio import AsyncIOMotorDatabase
from fastapi import HTTPException, status
from app.schemas.farmer_schema import CompleteProfileRequest, UpdateFarmRequest, UpdateProfileRequest

logger = logging.getLogger(__name__)


def _serialize_farmer(doc: dict) -> dict | None:
    """
    Converts MongoDB document to JSON-serializable dict.
    Works on a copy — never mutates the original document.
    """
    if doc is None:
        return None
    doc = dict(doc)
    doc["id"] = str(doc.pop("_id"))
    return doc


class FarmerService:
    def __init__(self, db: AsyncIOMotorDatabase):
        self.db = db
        self.col = db.farmers

    async def get_by_phone(self, phone: str) -> dict | None:
        """Returns farmer document or None if not found."""
        doc = await self.col.find_one({"phone": phone})
        return _serialize_farmer(doc) if doc else None

    async def get_by_id(self, farmer_id: str) -> dict | None:
        """Returns farmer document by ID or None."""
        if not ObjectId.is_valid(farmer_id):
            return None
        return _serialize_farmer(await self.col.find_one({"_id": ObjectId(farmer_id)}))

    async def create_farmer(self, phone: str) -> dict:
        """
        Creates minimal farmer record on first OTP verification.
        Profile completed in second step via complete_profile.
        """
        now = datetime.now(timezone.utc)
        doc = {
            "phone": phone,
            "name": None,
            "language": "english",
            "farm": None,
            "is_profile_complete": False,
            "is_active": True,
            "created_at": now,
            "updated_at": now,
        }
        result = await self.col.insert_one(doc)
        doc["_id"] = result.inserted_id
        logger.info(f"New farmer created: {phone} id: {result.inserted_id}")
        return _serialize_farmer(doc)

    async def complete_profile(
        self, farmer_id: str, data: CompleteProfileRequest
    ) -> dict:
        """
        Sets name, language, and farm details after OTP verification.
        Called from onboarding screen.
        """
        update_data = {
            "name": data.name,
            "language": data.language,
            "is_profile_complete": True,
            "updated_at": datetime.now(timezone.utc),
        }

        if data.farm:
            update_data["farm"] = data.farm.model_dump(exclude_none=True)

        return await self._update({"_id": ObjectId(farmer_id)}, {"$set": update_data})

    async def update_profile(self, farmer_id: str, data: UpdateProfileRequest) -> dict:
        fields = data.model_dump(exclude_none=True)
        if not fields:
            raise HTTPException(status_code=400, detail="No valid fields to update")
        fields["updated_at"] = datetime.now(timezone.utc)
        return await self._update({"_id": ObjectId(farmer_id)}, {"$set": fields})

    async def update_farm(self, farmer_id: str, data: UpdateFarmRequest) -> dict:
        """Merge a partial farm update, including for older accounts with a null farm."""
        fields = data.model_dump(exclude_none=True, exclude={"farm"})
        fields["updated_at"] = datetime.now(timezone.utc)
        assignments = {name: {"$literal": value} for name, value in fields.items()}
        if data.farm is not None:
            farm_fields = data.farm.model_dump(exclude_unset=True, mode="python")
            if farm_fields:
                assignments["farm"] = {
                    "$mergeObjects": ["$farm", {"$literal": farm_fields}]
                }
        return await self._update({"_id": ObjectId(farmer_id)}, [{"$set": assignments}])

    async def _update(self, query: dict, update: dict | list) -> dict:
        doc = await self.col.find_one_and_update(
            query, update, return_document=ReturnDocument.AFTER
        )
        if doc is None:
            raise HTTPException(status_code=404, detail="Farmer not found.")
        return _serialize_farmer(doc)

    async def deactivate(self, farmer_id: str) -> bool:
        """Soft delete — sets is_active=False."""
        result = await self.col.update_one(
            {"_id": ObjectId(farmer_id)},
            {"$set": {"is_active": False, "updated_at": datetime.now(timezone.utc)}}
        )
        return result.modified_count > 0
