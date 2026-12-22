from base64 import b64encode
from datetime import datetime, timedelta, timezone
from typing import Annotated

import httpx
from bson import ObjectId
from pymongo import ReturnDocument

from app.config import settings
from app.services.monitoring import area_acres, fetch_observations, satellite_image

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from pymongo.errors import DuplicateKeyError

from app.core.auth import get_current_farmer
from app.db.mongodb import get_db
from app.schemas.farmer_schema import FarmerProfileResponse
from app.services.farmer_service import FarmerService

router = APIRouter(prefix="/farms")
Label = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=80)]


class CreateFarm(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: Label
    crop_type: Label
    area_acres: float = Field(gt=0, allow_inf_nan=False)


class FarmResponse(CreateFarm):
    id: str
    boundary: list[tuple[float, float]] | None = None
    mapped_acres: float | None = None
    readings: list[dict] = Field(default_factory=list)
    checked_at: datetime | None = None
    alerts: bool = False
    version: int = 0


def farm_response(document: dict) -> FarmResponse:
    return FarmResponse(
        id=str(document["_id"]),
        boundary=document.get("boundary"),
        mapped_acres=document.get("mapped_acres"),
        readings=document.get("readings", []),
        checked_at=document.get("checked_at"),
        alerts=document.get("alerts", False),
        version=document.get("version", 0),
        name=document["name"],
        crop_type=document["crop_type"],
        area_acres=document["area_acres"],
    )


@router.get("", response_model=list[FarmResponse])
async def list_farms(farmer=Depends(get_current_farmer), db=Depends(get_db)):
    farms = db.farms.find({"farmer_id": farmer["_id"]}).sort("name_key", 1)
    return [farm_response(farm) async for farm in farms]


@router.post("", response_model=FarmResponse, status_code=201)
async def create_farm(payload: CreateFarm, farmer=Depends(get_current_farmer), db=Depends(get_db)):
    farm = {
        **payload.model_dump(),
        "farmer_id": farmer["_id"],
        "name_key": payload.name.casefold(),
    }
    try:
        await db.farms.insert_one(farm)
    except DuplicateKeyError as exc:
        raise HTTPException(409, "A farm with this name already exists.") from exc
    return farm_response(farm)


Longitude = Annotated[float, Field(ge=-180, le=180)]
Latitude = Annotated[float, Field(ge=-80, le=80)]


@router.put("/{field_id}/activate", response_model=FarmerProfileResponse)
async def activate(field_id: str, farmer=Depends(get_current_farmer), db=Depends(get_db)):
    return await FarmerService(db).select_farm(farmer["_id"], field_id)


class Boundary(BaseModel):
    points: list[tuple[Longitude, Latitude]] = Field(min_length=3, max_length=64)
    alerts: bool = False
    version: int = Field(ge=0)


def owned_field(field_id, farmer):
    if not ObjectId.is_valid(field_id):
        raise HTTPException(404, "Field not found")
    return {"_id": ObjectId(field_id), "farmer_id": farmer["_id"]}


@router.put("/{field_id}/boundary", response_model=FarmResponse)
async def save_boundary(field_id: str, payload: Boundary,
                        farmer=Depends(get_current_farmer), db=Depends(get_db)):
    try:
        area = area_acres(payload.points)
    except ValueError as exc:
        raise HTTPException(422, "Invalid field boundary") from exc
    query = owned_field(field_id, farmer)
    query["version"] = payload.version or {"$in": [None, 0]}
    changes = {"boundary": payload.points, "mapped_acres": area, "alerts": payload.alerts}
    previous = await db.farms.find_one(query, {"boundary": 1}) if payload.version else None
    if not previous or previous.get("boundary") != [list(point) for point in payload.points]:
        changes.update(readings=[], checked_at=None)
    updated = await db.farms.find_one_and_update(
        query, {"$set": changes, "$inc": {"version": 1}}, return_document=ReturnDocument.AFTER)
    if not updated:
        raise HTTPException(409, "Reload the field before saving.")
    return farm_response(updated)


@router.post("/{field_id}/monitor", response_model=FarmResponse)
async def monitor(field_id: str, farmer=Depends(get_current_farmer), db=Depends(get_db)):
    query = owned_field(field_id, farmer)
    farm = await db.farms.find_one(query)
    if not farm or not farm.get("boundary"):
        raise HTTPException(404, "Mapped field not found")
    now = datetime.now(timezone.utc)
    checked = farm.get("checked_at")
    if checked and checked.replace(tzinfo=timezone.utc) > now - timedelta(hours=12):
        return farm_response(farm)
    if settings.is_local or not (settings.COPERNICUS_CLIENT_ID and settings.COPERNICUS_CLIENT_SECRET):
        raise HTTPException(503, "Satellite service disabled")
    try:
        recent = await fetch_observations(farm["boundary"])
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
        raise HTTPException(502, "Satellite service unavailable") from exc
    history = {item["date"]: item for item in farm.get("readings", []) + recent}
    readings = [history[day] for day in sorted(history, reverse=True)[:60]]
    updated = await db.farms.find_one_and_update(
        {**query, "version": farm["version"]},
        {"$set": {"readings": readings, "checked_at": now}},
        return_document=ReturnDocument.AFTER)
    if not updated:
        raise HTTPException(409, "Field changed during monitoring")
    return farm_response(updated)


class PreviewCenter(BaseModel):
    vegetation: bool = False
    longitude: Longitude
    latitude: Latitude


@router.post("/{field_id}/imagery")
async def imagery(field_id: str, center: PreviewCenter, farmer=Depends(get_current_farmer), db=Depends(get_db)):
    if not await db.farms.find_one(owned_field(field_id, farmer), {"_id": 1}):
        raise HTTPException(404, "Field not found")
    if settings.is_local or not (settings.COPERNICUS_CLIENT_ID and settings.COPERNICUS_CLIENT_SECRET):
        raise HTTPException(503, "Satellite service disabled")
    try:
        image = await satellite_image(center.longitude, center.latitude, center.vegetation)
    except (httpx.HTTPError, ValueError, KeyError) as exc:
        raise HTTPException(502, "Satellite service unavailable") from exc
    return {"uri": "data:image/png;base64," + b64encode(image).decode("ascii"), "span": 4096}
