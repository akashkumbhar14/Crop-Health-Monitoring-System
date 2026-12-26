from datetime import datetime, timezone
from io import BytesIO
from threading import Lock

from fastapi import APIRouter, UploadFile, File, Form, HTTPException, Depends
from PIL import Image
from starlette.concurrency import run_in_threadpool

from app.config import settings
from app.core.auth import get_current_farmer
from app.db.mongodb import get_db
from app.services.advisor import advise
from app.repositories.pagination import page_params, read_page

router = APIRouter()
model_lock = Lock()
MAX_BYTES = 8 * 1024 * 1024
INVALID = "Use a clear sugarcane photo under 8 MB."


def classify(raw):
    try:
        with Image.open(BytesIO(raw), formats=["JPEG", "PNG", "WEBP"]) as image:
            if min(image.size) < 96 or image.width * image.height > 20_000_000:
                raise HTTPException(422, INVALID)
            image.load()
    except (OSError, ValueError, Image.DecompressionBombError) as exc:
        raise HTTPException(422, INVALID) from exc
    try:
        from app.ai.ml.sugarcane_predictor import SugarcanePredictor

        with model_lock:
            return SugarcanePredictor.get_instance().predict(BytesIO(raw))
    except (ImportError, OSError, KeyError, ValueError) as exc:
        raise HTTPException(503, "Model unavailable.") from exc


@router.post("/predictions/analyze")
async def analyze_crop(
    file: UploadFile = File(...),
    plant_name: str = Form(...),
    user_query: str = Form(default="Analyze this crop image", max_length=1500),
    language: str = Form(default="english"),
    farm_id: str | None = Form(default=None),
    farmer=Depends(get_current_farmer),
):
    if settings.is_local:
        raise HTTPException(503, "AI services are disabled in local mode.")
    selected = farmer.get("active_farm_id")
    if farm_id and farm_id != str(selected):
        raise HTTPException(409, "Reload the current farm.")
    raw = await file.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES or plant_name.lower().strip() != "sugarcane":
        raise HTTPException(422, INVALID)
    prediction = await run_in_threadpool(classify, raw)
    confidence = prediction["confidence"]
    if not settings.ML_CONFIDENCE_THRESHOLD <= confidence <= 1:
        return {"success": False, "reason": "uncertain", "confidence": confidence,
                "threshold": settings.ML_CONFIDENCE_THRESHOLD,
                "message": "The model could not identify a reliable match."}
    name = prediction["disease"]
    summary = await advise(user_query, language, f"Preliminary sugarcane screening: {name}")
    result = {
        "success": True,
        "disease": {"name": name, "confidence": f"{confidence:.0%}"},
        "summary": summary or "Preliminary result. Confirm with a crop expert before treatment.",
    }
    await get_db().disease_detections.insert_one({
        "farm_id": selected, "farmer_id": farmer["_id"], "detected_at": datetime.now(timezone.utc),
        "result": result, "language": language,
    })
    return result


def history_scope(farmer, active_only):
    query = {"farmer_id": farmer["_id"], "result.disease.name": {"$exists": True}}
    if active_only:
        query["farm_id"] = farmer.get("active_farm_id")
    return query


def public_scan(row):
    return {"id": str(row["_id"]), **{key: row[key] for key in
            ("detected_at", "result", "language") if key in row}}


@router.get("/predictions/history/page")
async def scan_page(active_only: bool = False, params=Depends(page_params),
                    farmer=Depends(get_current_farmer), db=Depends(get_db)):
    return await read_page(db.disease_detections, history_scope(farmer, active_only),
                           "detected_at", params, public_scan,
                           projection={"detected_at": 1, "result": 1, "language": 1})


@router.get("/predictions/history")
async def history(active_only: bool = False, farmer=Depends(get_current_farmer), db=Depends(get_db)):
    records = db.disease_detections.find(
        history_scope(farmer, active_only),
        {"_id": 0, "detected_at": 1, "result": 1, "language": 1},
    ).sort("detected_at", -1).limit(30)
    return [record async for record in records]
