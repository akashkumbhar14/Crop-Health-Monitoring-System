import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from bson import ObjectId
from fastapi import HTTPException
from pydantic import ValidationError

from app.api.v1.routes.farms import Boundary, monitor, save_boundary
from app.api.v1.routes.predictions import classify
from app.services.monitoring import area_acres
from app.integrations.copernicus import observations

POINTS = [(74, 17), (74.001, 17), (74.001, 17.001), (74, 17.001)]


class FieldTests(unittest.IsolatedAsyncioTestCase):
    async def test_boundary_round_trip(self):
        import mongomock

        fields = mongomock.MongoClient().test.farms
        owner = {"_id": ObjectId()}
        oid = fields.insert_one(dict(farmer_id=owner["_id"], name="East",
                                     crop_type="Sugarcane", area_acres=3)).inserted_id
        db = SimpleNamespace(farms=SimpleNamespace(
            find_one=AsyncMock(side_effect=fields.find_one),
            find_one_and_update=AsyncMock(side_effect=fields.find_one_and_update)))
        boundary = Boundary(points=POINTS, version=0, alerts=True)
        saved = await save_boundary(str(oid), boundary, owner, db)
        self.assertEqual(saved.boundary, POINTS)
        self.assertEqual(fields.find_one({"_id": oid})["boundary"], [list(p) for p in POINTS])
        self.assertTrue(saved.alerts)
        self.assertEqual(saved.version, 1)
        readings = [{"date": "2026-01-02", "ndvi": 0.68, "coverage": 95}]
        fields.update_one({"_id": oid}, {"$set": {"readings": readings}})
        changed = await save_boundary(str(oid), Boundary(points=POINTS, version=1), owner, db)
        self.assertFalse(changed.alerts)
        self.assertEqual(changed.readings, readings)
        with self.assertRaises(HTTPException) as stale:
            await save_boundary(str(oid), boundary, owner, db)
        self.assertEqual(stale.exception.status_code, 409)
        remapped = await save_boundary(str(oid), Boundary(points=POINTS[:3], version=2), owner, db)
        self.assertEqual(remapped.readings, [])

    def test_area_and_crossing(self):
        self.assertAlmostEqual(area_acres(POINTS), 2.93, places=1)
        for points in (POINTS + POINTS[:1], [POINTS[i] for i in (0, 2, 1, 3)]):
            with self.assertRaises(ValueError):
                area_acres(points)

    def test_boundary_coordinate_and_corner_limits(self):
        for points in (POINTS[:2], POINTS * 16 + POINTS[:1]):
            with self.assertRaises(ValidationError):
                Boundary(points=points, version=0)
        for corner in ((181, 17), (-181, 17), (74, 81), (74, -81),
                       (float("nan"), 17), (74, float("inf"))):
            with self.subTest(corner=corner), self.assertRaises(ValidationError):
                Boundary(points=[corner, *POINTS[1:]], version=0)

    def test_close_up_preserves_cell_edges_and_transparency(self):
        from io import BytesIO
        from PIL import Image
        from app.integrations.copernicus import close_up_preview
        sample = Image.new("RGBA", (64, 64), (32, 70, 50, 255))
        sample.putpixel((0, 0), (0, 0, 0, 0))
        buffer = BytesIO()
        sample.save(buffer, format="PNG")
        with Image.open(BytesIO(close_up_preview(buffer.getvalue()))) as image:
            self.assertEqual(image.size, (1024, 1024))
            self.assertEqual(image.getpixel((15, 15))[3], 0)
            self.assertEqual(image.getpixel((16, 15))[3], 255)

    def test_clouds_and_small_fields(self):
        def row(fraction, count):
            def band(mean):
                return {"bands": {"B0": {"stats": {"mean": mean, "sampleCount": count, "noDataCount": 0}}}}
            return {"interval": {"from": "2026-06-01T00:00:00Z"},
                    "outputs": {"clear": band(fraction), "index": band(0.4)}}
        self.assertEqual(observations([row(0.8, 10), row(0.4, 10), row(1, 4)]),
                         [{"date": "2026-06-01", "coverage": 80, "ndvi": 0.5}])

    async def test_owner_filter_and_cache(self):
        farmer = {"_id": ObjectId()}
        oid = ObjectId()
        db = SimpleNamespace(farms=AsyncMock())
        farm = dict(_id=oid, name="West", crop_type="Sugarcane", area_acres=3,
                    version=1, boundary=POINTS)
        db.farms.find_one_and_update.return_value = farm
        db.farms.find_one.return_value = {"area_acres": 3}
        await save_boundary(str(oid), Boundary(points=POINTS, version=0), farmer, db)
        query = db.farms.find_one_and_update.await_args.args[0]
        self.assertEqual(query["farmer_id"], farmer["_id"])
        self.assertEqual(query["_id"], oid)
        db.farms.find_one.return_value = farm
        with (patch("app.services.monitoring.settings") as settings,
              patch("app.services.monitoring.fetch_observations", return_value=[]) as fetch):
            settings.is_local = False
            await monitor(str(oid), farmer, db)
            farm.update(db.farms.find_one_and_update.await_args.args[1]["$set"])
            await monitor(str(oid), farmer, db)
            fetch.assert_awaited_once()
            db.farms.find_one.return_value = None
            with self.assertRaises(HTTPException) as denied:
                await monitor(str(oid), {"_id": ObjectId()}, db)
            self.assertEqual(denied.exception.status_code, 404)

    def test_invalid_upload(self):
        with self.assertRaises(HTTPException) as invalid:
            classify(b"not a jpeg")
        self.assertEqual(invalid.exception.status_code, 422)
