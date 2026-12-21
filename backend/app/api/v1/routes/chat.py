import uuid
from app.services.advisor import advise
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, Field
from app.config import settings
from app.core.auth import get_current_farmer
from app.memory.conversation_memory import ConversationMemory

router = APIRouter()


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1500, examples=["How do I treat red rot in sugarcane?"])
    plant_name: str | None = Field(
        default=None, max_length=80,
        examples=["sugarcane"],
        description="Optional crop context."
    )
    language: str = Field(default="english", examples=["marathi"])
    session_id: str | None = Field(default=None)


@router.post("/chat/message")
async def chat_message(
    payload: ChatRequest,
    farmer=Depends(get_current_farmer),
):
    if settings.is_local:
        raise HTTPException(503, "AI services are disabled in local mode.")
    user_id = str(farmer["_id"])
    summary = await ConversationMemory.get_summary(user_id)
    answer = await advise(payload.message, payload.language,
                          f"Crop: {payload.plant_name or 'unknown'}. Previous turns: {summary or ''}")
    if not answer:
        raise HTTPException(503, "Advisor unavailable. Try again later.")
    await ConversationMemory.update(user_id, payload.message, answer)
    return {"success": True, "session_id": payload.session_id or str(uuid.uuid4()), "message": answer}


@router.delete("/chat/memory")
async def clear_memory(farmer=Depends(get_current_farmer)):
    """Clear conversation memory for the current farmer."""
    user_id = str(farmer["_id"])
    await ConversationMemory.clear(user_id)
    return {"success": True, "message": "Conversation memory cleared."}


@router.get("/chat/memory")
async def get_memory(farmer=Depends(get_current_farmer)):
    """Get current conversation summary for the farmer."""
    user_id = str(farmer["_id"])
    summary = await ConversationMemory.get_summary(user_id)
    return {
        "user_id": user_id,
        "has_memory": summary is not None,
        "summary": summary,
    }
