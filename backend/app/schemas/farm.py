from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints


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


Longitude = Annotated[float, Field(ge=-180, le=180)]
Latitude = Annotated[float, Field(ge=-80, le=80)]


class Boundary(BaseModel):
    points: list[tuple[Longitude, Latitude]] = Field(min_length=3, max_length=64)
    alerts: bool = False
    version: int = Field(ge=0)


class PreviewCenter(BaseModel):
    vegetation: bool = False
    longitude: Longitude
    latitude: Latitude
