from datetime import datetime, timedelta, timezone
from math import cos, radians

from shapely.geometry import Polygon

from app.config import settings
from app.integrations.copernicus import fetch_observations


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


async def refresh_field(repository, field_id):
    """Used by manual checks and future scheduled jobs with the same ownership rules."""
    farm = await repository.get(field_id)
    if not farm or not farm.get("boundary"):
        return None
    now = datetime.now(timezone.utc)
    checked = farm.get("checked_at")
    if checked and checked.replace(tzinfo=timezone.utc) > now - timedelta(hours=12):
        return farm
    if settings.is_local or not (settings.COPERNICUS_CLIENT_ID and settings.COPERNICUS_CLIENT_SECRET):
        raise MonitoringDisabled
    recent = await fetch_observations(farm["boundary"])
    history = {item["date"]: item for item in farm.get("readings", []) + recent}
    readings = [history[day] for day in sorted(history, reverse=True)[:60]]
    updated = await repository.store_readings(field_id, farm.get("version", 0), readings, now)
    if not updated:
        raise BoundaryChanged
    return updated
