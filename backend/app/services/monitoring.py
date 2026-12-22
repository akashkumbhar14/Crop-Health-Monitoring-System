"""Daily Sentinel-2 statistics for a small WGS84 field."""
from datetime import datetime, timedelta, timezone
from math import asinh, tan, cos, radians, isfinite

import httpx
from shapely.geometry import Polygon

from app.config import settings


def area_acres(points):
    lon, lat = points[0]
    scale = 111320 * cos(radians(lat))
    shape = Polygon([((x - lon) * scale, (y - lat) * 111320) for x, y in points])
    if (not shape.is_valid or len(set(points)) != len(points)
            or not 100 <= shape.area <= 4_000_000
            or max(abs(v) for v in shape.bounds) > 3000):
        raise ValueError("Invalid field boundary")
    return round(shape.area / 4046.8564224, 3)


SCRIPT = """//VERSION=3
function setup() {
  return {input:["B04","B08","SCL","dataMask"], output:[
    {id:"index",bands:1,sampleType:"FLOAT32"},
    {id:"clear",bands:1,sampleType:"FLOAT32"},
    {id:"dataMask",bands:1}
  ]};
}
function evaluatePixel(s) {
  let sum = s.B08 + s.B04;
  let good = s.dataMask && [4,5].includes(s.SCL) && sum > 0;
  return {index:[good ? (s.B08-s.B04)/sum : 0],clear:[good ? 1 : 0],dataMask:[1]};
}
"""


def observations(rows):
    result = []
    for row in rows:
        if "outputs" not in row:
            continue
        bands = row["outputs"]
        clear = bands["clear"]["bands"]["B0"]["stats"]
        fraction = clear.get("mean")
        count = clear["sampleCount"] - clear["noDataCount"]
        if not fraction or not 0.6 <= fraction <= 1 or count * fraction < 5:
            continue
        mean = bands["index"]["bands"]["B0"]["stats"]["mean"] / fraction
        if isfinite(mean) and -1 <= mean <= 1:
            result.append(dict(date=row["interval"]["from"][:10],
                               ndvi=round(mean, 3), coverage=round(100 * fraction)))
    return sorted(result, key=lambda item: item["date"], reverse=True)


async def fetch_observations(points):
    end = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    start = end - timedelta(days=30)
    request = {
        "input": {
            "bounds": {"geometry": {"type": "Polygon", "coordinates": [points + [points[0]]]}},
            "data": [{"type": "sentinel-2-l2a"}],
        },
        "aggregation": {
            "timeRange": {"from": start.strftime("%Y-%m-%dT00:00:00Z"),
                          "to": end.strftime("%Y-%m-%dT00:00:00Z")},
            "aggregationInterval": {"of": "P1D"},
            "resx": 10 / (111320 * cos(radians(points[0][1]))),
            "resy": 10 / 111320,
            "evalscript": SCRIPT,
        },
    }
    async with httpx.AsyncClient(timeout=45) as client:
        headers = await authorization(client)
        response = await client.post("https://sh.dataspace.copernicus.eu/statistics/v1",
                                     json=request, headers=headers)
        response.raise_for_status()
        data = response.json()
        if data.get("status") != "OK":
            raise ValueError("Incomplete statistics")
        return observations(data["data"])


async def authorization(client):
    token = await client.post(
        "https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token",
        data={"grant_type": "client_credentials", "client_id": settings.COPERNICUS_CLIENT_ID,
              "client_secret": settings.COPERNICUS_CLIENT_SECRET})
    token.raise_for_status()
    return {"Authorization": "Bearer " + token.json()["access_token"]}


async def satellite_image(lon, lat, vegetation=False):
    # Fixed 4096 metre Web Mercator square, aligned with the editor projection.
    x = 6378137 * radians(lon)
    y = 6378137 * asinh(tan(radians(lat)))
    end = datetime.now(timezone.utc)
    request = {
        "input": {
            "bounds": {"bbox": [x-2048, y-2048, x+2048, y+2048],
                       "properties": {"crs": "http://www.opengis.net/def/crs/EPSG/0/3857"}},
            "data": [{"type": "sentinel-2-l2a", "dataFilter": {
                "timeRange": {"from": (end-timedelta(days=60)).strftime("%Y-%m-%dT00:00:00Z"),
                              "to": end.strftime("%Y-%m-%dT00:00:00Z")},
                "mosaickingOrder": "leastCC"}}],
        },
        "output": {"width": 512, "height": 512,
                   "responses": [{"identifier": "default", "format": {"type": "image/png"}}]},
        "evalscript": """//VERSION=3
function setup(){return {input:["B04","B03","B02","dataMask"],output:{bands:4}};}
function evaluatePixel(s){return [3*s.B04,3*s.B03,3*s.B02,s.dataMask];}""",
    }
    if vegetation:
        request["evalscript"] = """//VERSION=3
function setup(){return {input:["B04","B08","SCL","dataMask"],output:{bands:4}};}
function evaluatePixel(s){
  if(!s.dataMask || ![4,5].includes(s.SCL) || s.B08+s.B04<=0) return [0.5,0.5,0.5,1];
  let v=Math.max(0,Math.min(1,((s.B08-s.B04)/(s.B08+s.B04)-0.1)/0.7));
  return [0.91-0.86*v,0.74-0.32*v,0.40-0.22*v,1];
}"""
    async with httpx.AsyncClient(timeout=30) as client:
        headers = await authorization(client)
        response = await client.post("https://sh.dataspace.copernicus.eu/process/v1", json=request,
                                     headers={**headers, "Accept": "image/png"})
        response.raise_for_status()
        if not response.content.startswith(b"\x89PNG"):
            raise ValueError("Invalid imagery")
        return response.content
