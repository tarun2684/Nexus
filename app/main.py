import logging
from collections.abc import Awaitable, Callable

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import settings
from app.db import ping_db, ping_redis
from app.routers.ai import router as ai_router
from app.routers.auth import router as auth_router
from app.routers.completion import router as completion_router
from app.routers.history import router as history_router
from app.routers.leaderboard import router as leaderboard_router
from app.routers.me import router as me_router
from app.routers.posts import router as posts_router
from app.routers.quests import router as quests_router

app = FastAPI(title="Nexus")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in settings.cors_origins.split(",") if origin.strip()],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Idempotency-Key"],
)
app.include_router(quests_router)
app.include_router(auth_router)
app.include_router(ai_router)
app.include_router(me_router)
app.include_router(completion_router)
app.include_router(history_router)
app.include_router(leaderboard_router)
app.include_router(posts_router)

logger = logging.getLogger(__name__)


@app.exception_handler(HTTPException)
async def http_error_handler(_request: Request, exc: HTTPException) -> JSONResponse:
    """Keep expected API failures in the stable `{detail: ...}` format."""
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.detail},
        headers=exc.headers,
    )


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_request: Request, exc: RequestValidationError) -> JSONResponse:
    """Return field-level validation errors without exposing internal details."""
    errors = [
        {"loc": list(error["loc"]), "msg": error["msg"], "type": error["type"]}
        for error in exc.errors()
    ]
    return JSONResponse(status_code=422, content={"detail": errors})


@app.exception_handler(Exception)
async def unexpected_error_handler(_request: Request, exc: Exception) -> JSONResponse:
    """Log unexpected failures server-side and return a clean generic response."""
    logger.exception("Unhandled API error", exc_info=exc)
    return JSONResponse(status_code=500, content={"detail": "An unexpected server error occurred."})


async def _check(check_fn: Callable[[], Awaitable[None]]) -> str:
    """Runs a ping function and reports 'ok' or the error name."""
    try:
        await check_fn()
        return "ok"
    except Exception as exc:  # noqa: BLE001 - we want any failure reported
        return f"error: {type(exc).__name__}"


@app.get("/")
async def root():
    return {"app": "Nexus", "message": "It lives."}


@app.get("/health")
async def health():
    db = await _check(ping_db)
    redis = await _check(ping_redis)
    status = "ok" if db == "ok" and redis == "ok" else "degraded"
    return {"status": status, "db": db, "redis": redis}
