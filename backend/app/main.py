from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from contextlib import asynccontextmanager
import uvicorn
import logging

from app.config import settings
from app.db.mongodb import connect_db, close_db
from app.api.v1.routes.auth_routes import router as auth_router
from app.api.v1.routes.predictions import router as prediction_router
from app.api.v1.routes.chat import router as chat_router
from app.api.v1.routes.orders import router as orders_router
from app.api.v1.routes.community import router as community_router
from app.api.v1.routes.news import router as news_router
from app.api.v1.routes.farms import router as farms_router

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info(f"Starting {settings.APP_NAME} [{settings.APP_ENV}]...")

    if not settings.SECRET_KEY.strip():
        raise RuntimeError("Set SECRET_KEY in backend/.env before starting the API.")
    from app.core.otp import validate_provider
    validate_provider()

    # Connect MongoDB
    await connect_db()
    logger.info("MongoDB connected")

    # Setup MongoDB TTL index for conversation memory
    try:
        from app.memory.conversation_memory import ConversationMemory
        await ConversationMemory.ensure_ttl_index()
        logger.info("Conversation memory TTL index ready")
    except Exception as e:
        logger.warning(f"Memory TTL index setup failed: {e}")

    try:
        yield
    finally:
        await close_db()
        logger.info("MongoDB connection closed")


# Hide docs in production
app = FastAPI(
    title=f"{settings.APP_NAME} API",
    version="1.0.0",
    docs_url="/docs" if settings.debug_enabled else None,
    redoc_url="/redoc" if settings.debug_enabled else None,
    openapi_url="/openapi.json" if settings.debug_enabled else None,
    lifespan=lifespan,
)

@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    # FastAPI's default 422 payload echoes raw inputs, including credentials.
    if "/auth/" in request.url.path:
        return JSONResponse(status_code=422, content={"detail": "Check your login or profile details."})
    return await request_validation_exception_handler(request, exc)


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.get_allowed_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Catch all unhandled exceptions
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled error on {request.url}: {exc}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content={
            "success": False,
            "message": "Internal server error",
            "detail": str(exc) if settings.debug_enabled else "Something went wrong",
        },
    )


# Routes
app.include_router(auth_router, prefix="/api/v1/auth", tags=["Authentication"])
app.include_router(prediction_router, prefix="/api/v1", tags=["Prediction"])
app.include_router(chat_router, prefix="/api/v1", tags=["Chat"])
app.include_router(orders_router, prefix="/api/v1", tags=["Orders"])
app.include_router(community_router, prefix="/api/v1", tags=["Community"])
app.include_router(news_router, prefix="/api/v1", tags=["News"])
app.include_router(farms_router, prefix="/api/v1", tags=["Farms"])


@app.get("/", tags=["System"])
async def root():
    return {
        "message": f"Welcome to {settings.APP_NAME} API",
        "version": "1.0.0",
        "docs": "/docs",
        "health": "/health",
    }


@app.get("/health", tags=["System"])
async def health_check():
    """Health check for deployment services."""
    return {
        "status": "healthy",
        "app": settings.APP_NAME,
        "env": settings.APP_ENV,
    }


if __name__ == "__main__":
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=settings.APP_PORT,
        reload=settings.debug_enabled,
        log_level="debug" if settings.debug_enabled else "info",
    )
