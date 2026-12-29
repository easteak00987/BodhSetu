from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app import courses, lectures, reviews
from app.config import settings

live = settings.app_env == "production"
app = FastAPI(
    title="BodhSetu",
    docs_url=None if live else "/docs",
    redoc_url=None,
    openapi_url=None if live else "/openapi.json",
)
for part in (lectures, courses, reviews):
    app.include_router(part.router)


class Status(BaseModel):
    demo: bool
    speech_ready: bool


@app.get("/api/status")
def status() -> Status:
    demo = settings.speech_provider == "fake"
    return Status(demo=demo, speech_ready=demo or bool(settings.openai_api_key))


@app.middleware("http")
async def guard(request: Request, call_next: Callable[[Request], Awaitable[Response]]) -> Response:
    # Without this, any website open in the same browser could post files here and spend credit.
    origin = request.headers.get("origin")
    if request.method not in ("GET", "HEAD", "OPTIONS") and origin not in (
        None,
        settings.web_origin,
    ):
        return JSONResponse({"detail": "Not allowed from this site."}, 403)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.web_origin],
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Content-Type"],
)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1", "testserver"])
