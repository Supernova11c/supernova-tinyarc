from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import html
import logging
import os
import time
from contextlib import asynccontextmanager
from typing import Annotated, Any
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

import asyncpg
import httpx
import jwt
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from pathlib import Path

load_dotenv(Path(__file__).resolve().parent.parent / ".env.development.local")
load_dotenv(Path(__file__).resolve().parent / ".env")
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from jwt import PyJWKClient
from pydantic import BaseModel, Field, field_validator

from model import MODEL_ID, runtime

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger("tinyarc")
ADMIN_EMAIL = os.getenv("ADMIN_EMAIL", "Supernova11c.np@gmail.com").strip().lower()
RESEND_FROM = os.getenv("RESEND_FROM", "Supernova TinyArc <updates@supernova11c.int.yt>")
LOGO_URL = "https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Supernova-OlZx2UsqZoooZUUUnEI0I11NiwiuCs.png"


def clerk_frontend_host() -> str:
    key = os.getenv("CLERK_PUBLISHABLE_KEY") or os.getenv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY")
    if not key:
        raise RuntimeError("Clerk publishable key is not configured")
    encoded = key.split("_", 2)[-1].split("$", 1)[0]
    encoded += "=" * (-len(encoded) % 4)
    host = base64.urlsafe_b64decode(encoded).decode("ascii").strip("$")
    return host if host.startswith("https://") else f"https://{host}"


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.db = None
    app.state.model_task = asyncio.create_task(asyncio.to_thread(runtime.load))
    app.state.model_task.add_done_callback(lambda task: logger.exception("Model load failed", exc_info=task.exception()) if not task.cancelled() and task.exception() else None)
    database_url = os.getenv("DATABASE_URL")
    if database_url:
        parts = urlsplit(database_url)
        clean_query = urlencode([(key, value) for key, value in parse_qsl(parts.query) if key not in {"sslmode", "channel_binding"}])
        normalized_url = urlunsplit((parts.scheme, parts.netloc, parts.path, clean_query, parts.fragment))
        try:
            app.state.db = await asyncpg.create_pool(normalized_url, ssl="require", min_size=1, max_size=8, command_timeout=12)
        except Exception:
            logger.exception("Neon connection failed; story history and mailing preferences are unavailable")
    yield
    if app.state.db:
        await app.state.db.close()
    if not app.state.model_task.done():
        app.state.model_task.cancel()

app = FastAPI(title="Supernova TinyArc Spark API", version="1.0.0", lifespan=lifespan)
origins = [origin.strip() for origin in os.getenv("FRONTEND_ORIGIN", "http://localhost:5173,http://127.0.0.1:5173").split(",") if origin.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=False, allow_methods=["GET", "POST", "DELETE", "OPTIONS"], allow_headers=["Authorization", "Content-Type"])

class GenerateRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=4000)
    temperature: float = Field(default=0.7, ge=0.1, le=1.5)
    top_k: int = Field(default=30, ge=1, le=200)

    @field_validator("prompt")
    @classmethod
    def nonempty_prompt(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Prompt cannot be empty")
        return value

class SubscriptionRequest(BaseModel):
    subscribed: bool = True

class UpdateRequest(BaseModel):
    subject: str = Field(min_length=3, max_length=120)
    message: str = Field(min_length=10, max_length=6000)

_jwks_client: PyJWKClient | None = None
_jwks_url: str | None = None

async def current_user(authorization: Annotated[str | None, Header()] = None) -> dict[str, Any]:
    global _jwks_client, _jwks_url
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Sign in to continue.")
    token = authorization[7:]
    try:
        unverified = jwt.decode(token, options={"verify_signature": False, "verify_aud": False})
        issuer = unverified.get("iss")
        if not issuer or not isinstance(issuer, str):
            raise ValueError("Missing token issuer")
        expected_issuer = clerk_frontend_host().rstrip("/")
        if issuer.rstrip("/") != expected_issuer:
            raise ValueError("Unexpected token issuer")
        jwks_url = f"{expected_issuer}/.well-known/jwks.json"
        if _jwks_client is None or _jwks_url != jwks_url:
            _jwks_client, _jwks_url = PyJWKClient(jwks_url), jwks_url
        signing_key = await asyncio.to_thread(_jwks_client.get_signing_key_from_jwt, token)
        claims = jwt.decode(token, signing_key.key, algorithms=["RS256"], issuer=expected_issuer, options={"verify_aud": False})
        user_id = claims.get("sub")
        if not user_id:
            raise ValueError("Missing user subject")
        return {"id": user_id, "session_id": claims.get("sid")}
    except Exception as exc:
        logger.info("Rejected invalid Clerk session: %s", type(exc).__name__)
        raise HTTPException(status_code=401, detail="Your session is invalid or expired. Please sign in again.") from exc

async def database(request: Request) -> asyncpg.Pool:
    pool = request.app.state.db
    if not pool:
        raise HTTPException(status_code=503, detail="Story history and email preferences are temporarily unavailable.")
    return pool

async def is_admin(user_id: str) -> bool:
    secret = os.getenv("CLERK_SECRET_KEY")
    if not secret:
        raise HTTPException(status_code=503, detail="Admin email is not configured on this server.")
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            response = await client.get(f"https://api.clerk.com/v1/users/{user_id}", headers={"Authorization": f"Bearer {secret}"})
        response.raise_for_status()
        profile = response.json()
        email = next((item.get("email_address", "").lower() for item in profile.get("email_addresses", []) if item.get("id") == profile.get("primary_email_address_id") and item.get("verification", {}).get("status") == "verified"), "")
        return email == ADMIN_EMAIL
    except HTTPException:
        raise
    except Exception as exc:
        logger.warning("Admin identity lookup failed: %s", type(exc).__name__)
        raise HTTPException(status_code=503, detail="Could not verify administrator permissions.") from exc

@app.get("/api/health")
async def health(request: Request):
    return {"status": "ok", "backend_status": "online", "model_loading": runtime.loading, "model_available": runtime.available, "model_name": "Supernova TinyArc Spark", "model_id": MODEL_ID, "device": runtime.device, "database_available": request.app.state.db is not None}

@app.get("/api/model-info")
async def model_info():
    return {"model_name": "Supernova TinyArc Spark", "model_id": MODEL_ID, "parameter_count": 9506048, "vocabulary_size": 16000, "context_length": 512, "architecture": "Custom decoder-only Transformer: 6 layers, 8 attention heads, 256 hidden size, 832 intermediate size, RoPE, RMSNorm, SwiGLU, tied embeddings", "purpose": "Instruction-tuned short children's stories and storytelling; not a general-purpose chatbot.", "weights_available": runtime.available, "device": runtime.device}

@app.post("/api/generate")
async def generate(body: GenerateRequest, request: Request, user: Annotated[dict, Depends(current_user)]):
    if not runtime.available or runtime.spark is None:
        raise HTTPException(status_code=503, detail="The TinyArc Spark model is still loading. Please try again shortly.")
    pool = await database(request)
    started = time.perf_counter()
    def run_generation():
        import torch
        spark = runtime.spark
        formatted = "Instruction:\n" + body.prompt.strip() + "\nResponse:\n"
        encoded = spark.tokenizer.encode(formatted).ids
        max_input_tokens = 511
        if len(encoded) > max_input_tokens:
            encoded = encoded[-max_input_tokens:]
        input_ids = torch.tensor([[2] + encoded], dtype=torch.long, device=runtime.device)
        generated: list[int] = []
        stop_reason = "Emergency safety ceiling reached"
        with runtime.generation_lock, torch.inference_mode():
            for _ in range(1024):
                context = input_ids[:, -512:]
                logits, _ = spark.model(context)
                scores = logits[:, -1, :].float() / max(body.temperature, 1e-5)
                values, indices = torch.topk(scores, min(body.top_k, scores.size(-1)))
                filtered = torch.full_like(scores, float("-inf"))
                filtered.scatter_(1, indices, values)
                probabilities = torch.softmax(filtered, dim=-1)
                next_token = torch.multinomial(probabilities, num_samples=1)
                token_id = next_token.item()
                if token_id == 3:
                    stop_reason = "EOS token generated naturally"
                    break
                generated.append(token_id)
                input_ids = torch.cat([input_ids, next_token], dim=1)
        return spark.tokenizer.decode(generated).strip(), len(generated), stop_reason
    try:
        story, token_count, stop_reason = await asyncio.wait_for(asyncio.to_thread(run_generation), timeout=240)
    except asyncio.TimeoutError as exc:
        raise HTTPException(status_code=504, detail="Story generation timed out. Try a shorter prompt or lower generation settings.") from exc
    except torch_out_of_memory_types() as exc:
        if runtime.device == "cuda":
            import torch
            torch.cuda.empty_cache()
        logger.exception("TinyArc inference ran out of memory")
        raise HTTPException(status_code=503, detail="The model ran out of memory while generating. Try again or use a smaller batch of work.") from exc
    except Exception as exc:
        logger.exception("TinyArc inference failed")
        raise HTTPException(status_code=500, detail="Story generation failed. Please try again.") from exc
    elapsed = round(time.perf_counter() - started, 3)
    try:
        await pool.execute("INSERT INTO public.tinyarc_stories (clerk_user_id, prompt, story, generated_tokens, generation_time, stop_reason) VALUES ($1, $2, $3, $4, $5, $6)", user["id"], body.prompt, story, token_count, elapsed, stop_reason)
    except Exception:
        logger.exception("Could not save generated story to Neon")
        raise HTTPException(status_code=503, detail="The story was generated but could not be saved. Please retry when the database is available.")
    return {"success": True, "story": story, "generated_tokens": token_count, "generation_time": elapsed, "stop_reason": stop_reason, "device": runtime.device}

def torch_out_of_memory_types():
    try:
        import torch
        return (torch.OutOfMemoryError,)
    except ImportError:
        return ()

@app.get("/api/history")
async def story_history(request: Request, user: Annotated[dict, Depends(current_user)]):
    pool = await database(request)
    rows = await pool.fetch("SELECT id, prompt, story, generated_tokens, generation_time, stop_reason, created_at FROM public.tinyarc_stories WHERE clerk_user_id = $1 ORDER BY created_at DESC LIMIT 20", user["id"])
    return {"stories": [dict(row) for row in rows]}

@app.get("/api/newsletter")
async def newsletter_status(request: Request, user: Annotated[dict, Depends(current_user)]):
    pool = await database(request)
    row = await pool.fetchrow("SELECT clerk_user_id FROM public.tinyarc_subscribers WHERE clerk_user_id = $1", user["id"])
    return {"subscribed": row is not None}

@app.post("/api/newsletter")
async def update_subscription(body: SubscriptionRequest, request: Request, user: Annotated[dict, Depends(current_user)]):
    pool = await database(request)
    secret = os.getenv("CLERK_SECRET_KEY")
    async with httpx.AsyncClient(timeout=8) as client:
        response = await client.get(f"https://api.clerk.com/v1/users/{user['id']}", headers={"Authorization": f"Bearer {secret}"})
    if response.status_code != 200:
        raise HTTPException(status_code=503, detail="Your email address could not be verified with Clerk.")
    profile = response.json()
    email = next((item.get("email_address") for item in profile.get("email_addresses", []) if item.get("id") == profile.get("primary_email_address_id") and item.get("verification", {}).get("status") == "verified"), None)
    if not email:
        raise HTTPException(status_code=400, detail="Verify an email address on your Clerk account before subscribing.")
    if body.subscribed:
        await pool.execute("INSERT INTO public.tinyarc_subscribers (clerk_user_id, email) VALUES ($1, $2) ON CONFLICT (clerk_user_id) DO UPDATE SET email = EXCLUDED.email", user["id"], email)
    else:
        await pool.execute("DELETE FROM public.tinyarc_subscribers WHERE clerk_user_id = $1", user["id"])
    return {"subscribed": body.subscribed}

def make_unsubscribe_token(user_id: str) -> str:
    secret = os.getenv("UNSUBSCRIBE_SECRET") or os.getenv("CLERK_SECRET_KEY")
    if not secret:
        raise HTTPException(status_code=503, detail="Email unsubscribe links are not configured.")
    encoded = base64.urlsafe_b64encode(user_id.encode()).decode().rstrip("=")
    signature = hmac.new(secret.encode(), encoded.encode(), hashlib.sha256).hexdigest()
    return f"{encoded}.{signature}"

@app.get("/api/unsubscribe", response_class=HTMLResponse)
async def unsubscribe(request: Request, token: str = Query(min_length=8, max_length=600)):
    try:
        encoded, signature = token.split(".", 1)
        secret = os.getenv("UNSUBSCRIBE_SECRET") or os.getenv("CLERK_SECRET_KEY")
        expected = hmac.new(secret.encode(), encoded.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(signature, expected):
            raise ValueError("Bad signature")
        user_id = base64.urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4)).decode()
        pool = await database(request)
        await pool.execute("DELETE FROM public.tinyarc_subscribers WHERE clerk_user_id = $1", user_id)
        return HTMLResponse("<main style='font:16px system-ui;max-width:560px;margin:12vh auto;padding:24px;color:#20263b'><h1>You are unsubscribed</h1><p>You will no longer receive Supernova TinyArc product updates at this address.</p></main>")
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail="This unsubscribe link is invalid.") from exc

@app.post("/api/admin/updates")
async def send_update(body: UpdateRequest, request: Request, user: Annotated[dict, Depends(current_user)]):
    if not await is_admin(user["id"]):
        raise HTTPException(status_code=403, detail="Only the Supernova administrator can send product updates.")
    api_key = os.getenv("RESEND_API_KEY")
    if not api_key:
        raise HTTPException(status_code=503, detail="Resend is not configured for this environment.")
    pool = await database(request)
    rows = await pool.fetch("SELECT clerk_user_id, email FROM public.tinyarc_subscribers ORDER BY subscribed_at ASC")
    if not rows:
        return {"sent": 0, "failed": 0}
    subject, message = html.escape(body.subject), html.escape(body.message).replace("\n", "<br>")
    app_url = os.getenv("PUBLIC_APP_URL", origins[0] if origins else "http://localhost:5173").rstrip("/")
    semaphore = asyncio.Semaphore(4)
    async def deliver(row):
        async with semaphore:
            token = make_unsubscribe_token(row["clerk_user_id"])
            unsubscribe_url = f"{app_url}/api/unsubscribe?token={token}"
            payload = {"from": RESEND_FROM, "to": [row["email"]], "subject": body.subject, "html": f"<div style='background:#f6f7fc;padding:36px 16px;font-family:Arial,sans-serif'><div style='max-width:560px;margin:auto;background:#fff;border:1px solid #e7e9f1;border-radius:18px;padding:32px'><img src='{LOGO_URL}' alt='Supernova AI' width='56' height='56' style='border-radius:14px;object-fit:cover'><p style='color:#596582;font-size:12px;letter-spacing:1px;font-weight:bold;margin-top:24px'>SUPERNOVA TINYARC SPARK</p><h1 style='color:#20263b;font-size:24px'>{subject}</h1><div style='color:#586179;line-height:1.7;white-space:normal'>{message}</div><p style='margin-top:30px;color:#9aa1b3;font-size:12px'>A little spark for big imaginations.</p><a href='{unsubscribe_url}' style='color:#69738b;font-size:12px'>Unsubscribe from product updates</a></div></div>"}
            async with httpx.AsyncClient(timeout=15) as client:
                response = await client.post("https://api.resend.com/emails", headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}, json=payload)
            return response.is_success
    responses = await asyncio.gather(*(deliver(row) for row in rows), return_exceptions=True)
    sent = sum(result is True for result in responses)
    failed = len(responses) - sent
    if failed:
        logger.warning("Admin email broadcast had %s failed sends", failed)
    return {"sent": sent, "failed": failed}
