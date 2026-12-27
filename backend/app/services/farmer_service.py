import logging
from datetime import datetime, timezone
from bson import ObjectId
from shapely.geometry import Polygon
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
    doc.pop("password_hash", None)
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

    async def get_by_email(self, email: str):
        return _serialize_farmer(await self.col.find_one({"email": email, "email_verified": True}))

    async def get_by_id(self, farmer_id: str) -> dict | None:
        """Returns farmer document by ID or None."""
        if not ObjectId.is_valid(farmer_id):
            return None
        return _serialize_farmer(await self.col.find_one({"_id": ObjectId(farmer_id)}))

    async def profile(self, farmer: dict) -> dict:
        """Resolve the selected field without copying its data into the farmer record."""
        field_id = farmer.get("active_farm_id")
        if not field_id:
            return farmer
        field = await self.db.farms.find_one({
            "_id": ObjectId(field_id), "farmer_id": ObjectId(farmer["id"])
        })
        if not field:
            raise HTTPException(409, "Select an available farm.")
        details = {key: field.get(key) for key in (
            "name", "area_acres", "crop_type", "soil_type", "irrigation_type",
            "planting_date", "mapped_acres"
        )}
        details["entered_acres"] = field.get("entered_acres", field.get("area_acres"))
        if field.get("mapped_acres"):
            details["area_acres"] = field["mapped_acres"]
        if field.get("boundary"):
            point = Polygon(field["boundary"]).representative_point()
            details["location"] = {"type": "Point", "coordinates": [point.x, point.y]}
        details["alerts"] = field.get("alerts", False)
        details["readings"] = field.get("readings", [])[:2]
        return {**farmer, "active_farm_id": str(field_id), "farm": details}

    async def select_farm(self, owner: ObjectId, field_id: str) -> dict:
        if not ObjectId.is_valid(field_id) or not await self.db.farms.find_one(
            {"_id": ObjectId(field_id), "farmer_id": owner}, {"_id": 1}
        ):
            raise HTTPException(404, "Field not found")
        selected = await self._update({"_id": owner}, {"$set": {
            "active_farm_id": ObjectId(field_id), "updated_at": datetime.now(timezone.utc)
        }})
        return await self.profile(selected)

    async def edit_selected(self, owner: ObjectId, data: UpdateFarmRequest) -> dict:
        if not data.active_farm_id or not ObjectId.is_valid(data.active_farm_id):
            raise HTTPException(409, "Reload the current farm.")
        current = await self.col.find_one({"_id": owner, "active_farm_id": ObjectId(data.active_farm_id)})
        if not current:
            raise HTTPException(409, "Reload the current farm.")
        fields = data.farm.model_dump(exclude_unset=True) if data.farm else {}
        if not fields or "location" in fields:
            raise HTTPException(422, "Use the map to change a field location.")
        if "crop_type" in fields:
            crop = (fields["crop_type"] or "").strip()
            if not 2 <= len(crop) <= 80:
                raise HTTPException(422, "Invalid crop name.")
            fields["crop_type"] = crop
        if "area_acres" in fields and not 0 < (fields["area_acres"] or 0) < float("inf"):
            raise HTTPException(422, "Enter a positive area.")
        target = {"_id": current["active_farm_id"], "farmer_id": owner}
        if "area_acres" in fields:
            # Legacy profile clients cannot overwrite a mapped measurement.
            target["mapped_acres"] = None
            fields["entered_acres"] = fields["area_acres"]
        result = await self.db.farms.update_one(target, {"$set": fields})
        if not result.matched_count and "area_acres" in fields:
            raise HTTPException(409, "Use the boundary editor to change mapped acreage.")
        if not result.matched_count:
            raise HTTPException(404, "Field not found")
        return await self.profile(_serialize_farmer(current))

    async def create_farmer(self, phone: str | None, *, email: str | None = None) -> dict:
        """
        Creates minimal farmer record on first OTP verification.
        Profile completed in second step via complete_profile.
        """
        now = datetime.now(timezone.utc)
        doc = {
            **({"email": email, "email_verified": True} if email else {"phone": phone}),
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
        logger.info("New farmer created")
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

        query = {"_id": ObjectId(farmer_id)}
        if data.password is not None:
            from app.core.passwords import hash_password
            query.update({"email": data.email, "email_verified": True,
                          "is_profile_complete": False, "password_hash": {"$exists": False}})
            update_data["password_hash"] = await hash_password(data.password)

        if data.farm:
            update_data["farm"] = data.farm.model_dump(exclude_none=True)

        return await self._update(query, {"$set": update_data})

    async def update_profile(self, farmer_id: str, data: UpdateProfileRequest) -> dict:
        fields = data.model_dump(exclude_none=True)
        if not fields:
            raise HTTPException(status_code=400, detail="No valid fields to update")
        fields["updated_at"] = datetime.now(timezone.utc)
        return await self._update({"_id": ObjectId(farmer_id)}, {"$set": fields})

    async def update_farm(self, farmer_id: str, data: UpdateFarmRequest) -> dict:
        """Merge a partial farm update, including for older accounts with a null farm."""
        fields = data.model_dump(exclude_none=True, exclude={"farm", "active_farm_id"})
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
