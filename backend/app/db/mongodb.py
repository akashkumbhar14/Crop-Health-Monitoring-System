from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from app.config import settings
from app.core.otp import OTP_TTL_SECONDS
import logging

logger = logging.getLogger(__name__)

_client: AsyncIOMotorClient = None
_db: AsyncIOMotorDatabase = None


async def connect_db():
    """Called once at app startup."""
    global _client, _db

    _client = AsyncIOMotorClient(
        settings.MONGODB_URL,
        serverSelectionTimeoutMS=5000,
        maxPoolSize=10,
        minPoolSize=2,
    )

    _db = _client[settings.MONGODB_DB_NAME]
    await _client.admin.command("ping")
    logger.info(f"MongoDB connected — database: '{settings.MONGODB_DB_NAME}'")

    await _create_indexes()


async def close_db():
    """Called once at app shutdown."""
    global _client
    if _client:
        _client.close()
        logger.info("MongoDB connection closed")


def get_db() -> AsyncIOMotorDatabase:
    """
    Dependency injected into FastAPI routes.
    Usage:
        async def my_route(db = Depends(get_db)):
    """
    if _db is None:
        raise RuntimeError("Database not initialized. Call connect_db() first.")
    return _db


async def ensure_login_indexes(farmers):
    for key in ("phone", "email"):
        await farmers.create_index(key, name=f"unique_{key}_string", unique=True,
                                   partialFilterExpression={key: {"$type": "string"}})


async def _create_indexes():
    """Create all indexes at startup. Safe to run multiple times."""
    db = get_db()

    # farmers
    await ensure_login_indexes(db.farmers)
    if not settings.is_local and settings.EMAIL_OTP_TRANSPORT != "disabled":
        indexes = await db.farmers.index_information()
        if any(spec.get("unique") and spec["key"] == [("phone", 1)]
               and not spec.get("partialFilterExpression") and not spec.get("sparse")
               for spec in indexes.values()):
            raise RuntimeError("Legacy phone index blocks email registration. See backend/EMAIL_LOGIN.md.")
    await db.email_codes.create_index("email", unique=True)
    await db.email_codes.create_index("created_at", expireAfterSeconds=300)
    await db.email_limits.create_index("expires_at", expireAfterSeconds=0)
    await db.farmers.create_index("created_at")
    await db.farmers.create_index([("farm.location", "2dsphere")])
    await db.farms.create_index([("farmer_id", 1), ("name_key", 1)], unique=True)

    # otp_store — auto-expire after 10 minutes
    await db.otp_store.create_index("phone", unique=True)
    await db.otp_store.create_index("created_at", expireAfterSeconds=OTP_TTL_SECONDS)

    # orders
    await db.orders.create_index([("farmer_id", 1), ("request_id", 1)], unique=True)
    await db.orders.create_index([("farmer_id", 1), ("created_at", -1)])

    # disease_detections
    await db.disease_detections.create_index([("farmer_id", 1), ("detected_at", -1)])

    await db.questions.create_index([("status", 1), ("created_at", -1)])
    await db.questions.create_index([("farmer_id", 1), ("created_at", -1)])

    await db.disease_detections.create_index([("farmer_id", 1), ("farm_id", 1), ("detected_at", -1)])

    # advisories
    await db.advisories.create_index([("farmer_id", 1), ("created_at", -1)])

    # conversation_memory — auto-expire after configured TTL
    await db.conversation_memory.create_index("user_id", unique=True)
    await db.conversation_memory.create_index(
        "expires_at", expireAfterSeconds=0
    )

    logger.info("MongoDB indexes created/verified")
