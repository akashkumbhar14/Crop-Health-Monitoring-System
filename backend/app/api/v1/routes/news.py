import asyncio

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException

from app.core.auth import get_current_farmer
from app.db.mongodb import get_db
from app.repositories.farms import FarmRepository
from app.schemas.farmer_schema import ProfileLanguage
from app.services.news import shared_feed
from app.services.news_translation import localized

router = APIRouter()


@router.get("/news")
async def farming_news(language: ProfileLanguage | None = None, farm_id: str | None = None,
                       text_only: bool = False,
                       farmer=Depends(get_current_farmer), db=Depends(get_db)):
    farm = {}
    if farm_id:
        if not ObjectId.is_valid(farm_id):
            raise HTTPException(422, "Invalid farm ID")
        farm = await FarmRepository(db, farmer["_id"]).get(ObjectId(farm_id), {"boundary": 1, "crop_type": 1})
        if not farm:
            raise HTTPException(404, "Farm unavailable")
    items = await shared_feed(farm)
    if language is None:
        return {"items": items}
    try:
        translated = await asyncio.wait_for(localized(items, language), timeout=10)
    except asyncio.TimeoutError:
        translated = items
    if text_only:
        return {"items": [{key: row[key] for key in ("link", "title", "description", "language")}
                          for row in translated]}
    return {"items": translated}
