from base64 import b64encode

import httpx
from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException
from pymongo.errors import DuplicateKeyError

from app.config import settings
from app.integrations.copernicus import satellite_image
from app.repositories.farms import FarmRepository
from app.repositories.pagination import page_params
from app.schemas.farm import Boundary, CreateFarm, FarmResponse, PreviewCenter, farm_response
from app.services.monitoring import (
    BoundaryChanged, MonitoringDisabled, RefreshInProgress, area_acres, refresh_field,
)
from app.core.auth import get_current_farmer
from app.db.mongodb import get_db
from app.schemas.farmer_schema import FarmerProfileResponse
from app.services.farmer_service import FarmerService

router = APIRouter(prefix="/farms")


@router.get("", response_model=list[FarmResponse])
async def list_farms(farmer=Depends(get_current_farmer), db=Depends(get_db)):
    farms = FarmRepository(db, farmer["_id"]).list()
    return [farm_response(farm) async for farm in farms]


@router.get("/page")
async def farm_page(focus: str | None = None, params=Depends(page_params),
                    farmer=Depends(get_current_farmer), db=Depends(get_db)):
    pinned = parse_id(focus) if focus and params[0] > 1 else None
    return await FarmRepository(db, farmer["_id"]).page(params, farm_response, pinned)


@router.post("", response_model=FarmResponse, status_code=201)
async def create_farm(payload: CreateFarm, farmer=Depends(get_current_farmer), db=Depends(get_db)):
    data = payload.model_dump(exclude_none=True)
    data["entered_acres"] = payload.area_acres
    if payload.boundary:
        try:
            mapped = area_acres(payload.boundary)
        except ValueError as exc:
            raise HTTPException(422, "Invalid field boundary") from exc
        data.update(area_acres=mapped, mapped_acres=mapped, version=1)
    elif payload.alerts:
        raise HTTPException(422, "Map a boundary before enabling alerts.")
    try:
        farm = await FarmRepository(db, farmer["_id"]).create(data)
    except DuplicateKeyError as exc:
        raise HTTPException(409, "A farm with this name already exists.") from exc
    return farm_response(farm)


@router.put("/{field_id}/activate", response_model=FarmerProfileResponse)
async def activate(field_id: str, farmer=Depends(get_current_farmer), db=Depends(get_db)):
    return await FarmerService(db).select_farm(farmer["_id"], field_id)


def parse_id(field_id):
    if not ObjectId.is_valid(field_id):
        raise HTTPException(404, "Field not found")
    return ObjectId(field_id)


@router.put("/{field_id}/boundary", response_model=FarmResponse)
async def save_boundary(field_id: str, payload: Boundary,
                        farmer=Depends(get_current_farmer), db=Depends(get_db)):
    try:
        area = area_acres(payload.points)
    except ValueError as exc:
        raise HTTPException(422, "Invalid field boundary") from exc
    updated = await FarmRepository(db, farmer["_id"]).save_boundary(parse_id(field_id), payload, area)
    if not updated:
        raise HTTPException(409, "Reload the field before saving.")
    return farm_response(updated)


@router.post("/{field_id}/monitor", response_model=FarmResponse,
             responses={423: {"description": "Satellite check in progress. Retry shortly."}})
async def monitor(field_id: str, farmer=Depends(get_current_farmer), db=Depends(get_db)):
    try:
        farm = await refresh_field(FarmRepository(db, farmer["_id"]), parse_id(field_id))
    except MonitoringDisabled as exc:
        raise HTTPException(503, "Satellite service disabled") from exc
    except RefreshInProgress as exc:
        raise HTTPException(423, "Satellite check in progress. Retry shortly.") from exc
    except BoundaryChanged as exc:
        raise HTTPException(409, "Field changed during monitoring") from exc
    except (TimeoutError, httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
        raise HTTPException(502, "Satellite service unavailable") from exc
    if not farm:
        raise HTTPException(404, "Mapped field not found")
    return farm_response(farm)


@router.post("/draft/imagery")
async def draft_imagery(center: PreviewCenter, farmer=Depends(get_current_farmer)):
    return await preview_image(center)


@router.post("/{field_id}/imagery")
async def imagery(field_id: str, center: PreviewCenter, farmer=Depends(get_current_farmer), db=Depends(get_db)):
    if not await FarmRepository(db, farmer["_id"]).get(parse_id(field_id), {"_id": 1}):
        raise HTTPException(404, "Field not found")
    return await preview_image(center)


async def preview_image(center):
    if settings.is_local or not (settings.COPERNICUS_CLIENT_ID and settings.COPERNICUS_CLIENT_SECRET):
        raise HTTPException(503, "Satellite service disabled")
    try:
        close_up = center.close_up and not center.vegetation
        image = await satellite_image(center.longitude, center.latitude, center.vegetation, close_up=close_up)
    except (httpx.HTTPError, ValueError, KeyError) as exc:
        raise HTTPException(502, "Satellite service unavailable") from exc
    return {"uri": "data:image/png;base64," + b64encode(image).decode("ascii"), "span": 512 if close_up else 4096}
