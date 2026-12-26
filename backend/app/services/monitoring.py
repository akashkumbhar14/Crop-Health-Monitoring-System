import asyncio
from datetime import datetime, timedelta, timezone
from math import cos, radians
from uuid import uuid4

from shapely.geometry import Polygon

from app.config import settings
from app.integrations.copernicus import fetch_observations

CACHE_DURATION = timedelta(hours=12)
CLAIM_DURATION = timedelta(minutes=3)
PROVIDER_TIMEOUT_SECONDS = 120


def area_acres(points):
    lon, lat = points[0]
    scale = 111320 * cos(radians(lat))
    shape = Polygon([((x - lon) * scale, (y - lat) * 111320) for x, y in points])
    if (not shape.is_valid or len(set(points)) != len(points)
            or not 100 <= shape.area <= 4_000_000
            or max(abs(v) for v in shape.bounds) > 3000):
        raise ValueError("Invalid field boundary")
    return round(shape.area / 4046.8564224, 3)


class MonitoringDisabled(Exception):
    pass


class BoundaryChanged(Exception):
    pass


class RefreshInProgress(Exception):
    pass


def is_fresh(farm, now):
    checked = farm.get("checked_at")
    return checked is not None and checked.replace(tzinfo=timezone.utc) > now - CACHE_DURATION


def merge_readings(previous, recent):
    history = {item["date"]: item for item in previous + recent}
    return [history[day] for day in sorted(history, reverse=True)[:60]]


async def refresh_field(repository, field_id):
    """Used by manual checks and future scheduled jobs with the same ownership rules."""
    farm = await repository.get(field_id)
    if not farm or not farm.get("boundary"):
        return None
    now = datetime.now(timezone.utc)
    if is_fresh(farm, now):
        return farm
    if settings.is_local or not (settings.COPERNICUS_CLIENT_ID and settings.COPERNICUS_CLIENT_SECRET):
        raise MonitoringDisabled

    version = farm.get("version", 0)
    token = uuid4().hex
    claimed = await repository.claim_refresh(
        field_id, version, token, now, now - CACHE_DURATION, now + CLAIM_DURATION)
    if not claimed:
        current = await repository.get(field_id)
        if not current or not current.get("boundary"):
            return None
        if current.get("version", 0) != version:
            raise BoundaryChanged
        if is_fresh(current, datetime.now(timezone.utc)):
            return current
        raise RefreshInProgress

    updated = None
    try:
        async with asyncio.timeout(PROVIDER_TIMEOUT_SECONDS):
            recent = await fetch_observations(claimed["boundary"])
        readings = merge_readings(claimed.get("readings", []), recent)
        updated = await repository.store_readings(
            field_id, version, token, readings, datetime.now(timezone.utc))
        if not updated:
            raise BoundaryChanged
        return updated
    finally:
        if not updated:
            await repository.release_refresh(field_id, version, token)
