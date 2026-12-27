from datetime import datetime, timezone
from app.schemas.farmer_schema import ProfileLanguage

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from app.config import settings
from app.core.auth import get_current_farmer
from app.db.mongodb import get_db
from app.repositories.pagination import page_params, read_page

router = APIRouter(prefix="/community")


class Question(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    text: str = Field(min_length=5, max_length=800)
    language: ProfileLanguage


class Review(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    answer: str | None = Field(default=None, min_length=5, max_length=1200)


def is_expert(farmer):
    return str(farmer["_id"]) in {value.strip() for value in settings.EXPERT_FARMER_IDS.split(",")}


@router.post("", status_code=201)
async def ask(payload: Question, farmer=Depends(get_current_farmer), db=Depends(get_db)):
    await db.questions.insert_one({**payload.model_dump(), "farmer_id": farmer["_id"],
                                   "status": "pending", "created_at": datetime.now(timezone.utc)})
    return {"status": "pending"}


def visible_questions(farmer, expert):
    criteria = [{"status": "published"}, {"farmer_id": farmer["_id"]}]
    if expert:
        criteria.append({"status": "pending"})
    return {"$or": criteria}


def public_question(item, farmer):
    return {"id": str(item["_id"]), "text": item["text"], "status": item["status"],
            "language": item["language"], "answer": item.get("answer"),
            "created_at": item["created_at"], "mine": farmer["_id"] == item["farmer_id"]}


@router.get("/page")
async def question_page(params=Depends(page_params), farmer=Depends(get_current_farmer), db=Depends(get_db)):
    expert = is_expert(farmer)
    page = await read_page(db.questions, visible_questions(farmer, expert), "created_at",
                           params, lambda row: public_question(row, farmer))
    return {**page, "expert": expert}


@router.get("")
async def feed(farmer=Depends(get_current_farmer), db=Depends(get_db)):
    expert = is_expert(farmer)
    cursor = db.questions.find(visible_questions(farmer, expert)).sort("created_at", -1).limit(100)
    questions = [public_question(row, farmer) async for row in cursor]
    return {"expert": expert, "questions": questions}


@router.post("/{question_id}/review")
async def review(question_id: str, payload: Review, farmer=Depends(get_current_farmer), db=Depends(get_db)):
    if not is_expert(farmer):
        raise HTTPException(403, "Reviewer access required")
    if not ObjectId.is_valid(question_id):
        raise HTTPException(404, "Invalid question")
    changes = {"answer": payload.answer, "status": "published" if payload.answer else "declined",
               "reviewed_at": datetime.now(timezone.utc), "reviewer_id": farmer["_id"]}
    result = await db.questions.update_one(
        {"_id": ObjectId(question_id), "farmer_id": {"$ne": farmer["_id"]}, "status": "pending"},
        {"$set": changes})
    if not result.modified_count:
        raise HTTPException(409, "Question unavailable for review")
    return {"status": changes["status"]}
