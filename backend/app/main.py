from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
import hashlib
from pathlib import Path
from typing import Optional

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.anti_fake import (
    DUPLICATE_DHASH_THRESHOLD,
    decode_and_validate_camera_image,
    dhash_hamming_distance,
    haversine_km,
)
from app.config import IS_VERCEL, UPLOAD_DIR, settings
from app.database import Base, SessionLocal, engine, get_db
from app.models import PushSubscription, RecordingSpot
from app.push import send_new_spot_push_notifications
from app.schemas import (
    PushSubscribePayload,
    PushUnsubscribePayload,
    SpotOut,
    SpotUploadCreate,
    VillageSearchResponse,
)
from app.security import get_client_ip, rate_limiter
from app.seed import seed_real_2027_spots
from app.storage import store_event_photo
from app.telugu import format_bilingual_village_name


IST_TZ = timezone(timedelta(hours=5, minutes=30))
AUTO_REMOVE_HOURS = 3
_initialized = False


def ensure_db_initialized() -> None:
    global _initialized
    if _initialized:
        return
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_real_2027_spots(db)
    finally:
        db.close()
    _initialized = True


def cleanup_expired_uploads(db: Session) -> int:
    """
    Automatically remove completed user-uploaded recording dance events
    once their scheduled duration has passed, so visitors never waste a trip.
    """
    now_utc = datetime.now(timezone.utc)
    uploaded_rows = (
        db.query(RecordingSpot)
        .filter(
            RecordingSpot.source_type == "user_upload",
            RecordingSpot.expires_at.isnot(None),
        )
        .all()
    )
    removed = 0
    for row in uploaded_rows:
        exp = (
            row.expires_at
            if row.expires_at.tzinfo is not None
            else row.expires_at.replace(tzinfo=timezone.utc)
        )
        if exp <= now_utc:
            db.delete(row)
            removed += 1
    if removed > 0:
        db.commit()
    return removed


def compute_event_expiry_utc(start_time_hhmm: str, duration_hours: int) -> datetime:
    """
    Compute exact UTC expiry timestamp from IST start time + duration.
    If the start time + duration window is still ahead today, expire at start + duration.
    Otherwise schedule for the upcoming start time window (next occurrence) or at least +duration from now.
    """
    now_ist = datetime.now(IST_TZ)
    hour, minute = [int(p) for p in start_time_hhmm.split(":")]
    start_ist = now_ist.replace(hour=hour, minute=minute, second=0, microsecond=0)
    end_ist = start_ist + timedelta(hours=duration_hours)

    # If the event already ended earlier today (e.g. uploaded late night for next evening), shift +1 day
    if end_ist <= now_ist:
        start_ist = start_ist + timedelta(days=1)
        end_ist = start_ist + timedelta(hours=duration_hours)

    return end_ist.astimezone(timezone.utc)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ensure_db_initialized()
    yield


app = FastAPI(
    title="Sankranti 2027 Recording Dance — Visit & Upload API",
    version="2.3.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list + ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

if not IS_VERCEL:
    app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")


def _to_spot_out(
    spot: RecordingSpot,
    ref_lat: Optional[float] = None,
    ref_lng: Optional[float] = None,
) -> SpotOut:
    dist = None
    if ref_lat is not None and ref_lng is not None:
        dist = round(haversine_km(ref_lat, ref_lng, spot.latitude, spot.longitude), 1)
    return SpotOut(
        id=spot.id,
        village_name=spot.village_name,
        district=spot.district,
        year=spot.year,
        start_time=spot.start_time,
        duration_hours=spot.duration_hours or AUTO_REMOVE_HOURS,
        expires_at=spot.expires_at,
        latitude=spot.latitude,
        longitude=spot.longitude,
        gps_accuracy_meters=spot.gps_accuracy_meters,
        photo_url=spot.photo_url,
        source_type=spot.source_type,
        source_note=spot.source_note,
        distance_km=dist,
        captured_at=spot.captured_at,
        created_at=spot.created_at,
    )


@app.get("/api/health")
def health(db: Session = Depends(get_db)):
    ensure_db_initialized()
    cleanup_expired_uploads(db)
    total = db.query(func.count(RecordingSpot.id)).scalar() or 0
    uploads = (
        db.query(func.count(RecordingSpot.id))
        .filter(RecordingSpot.source_type == "user_upload")
        .scalar()
        or 0
    )
    return {
        "status": "ok",
        "festival_year": 2027,
        "total_spots": total,
        "user_uploads": uploads,
    }


@app.get("/api/spots", response_model=list[SpotOut])
def list_spots(
    source: Optional[str] = Query(default=None),
    lat: Optional[float] = Query(default=None, ge=-90.0, le=90.0),
    lng: Optional[float] = Query(default=None, ge=-180.0, le=180.0),
    db: Session = Depends(get_db),
):
    """Returns active 2027 recording dance spots (expired user uploads are auto-removed)."""
    ensure_db_initialized()
    cleanup_expired_uploads(db)

    q = db.query(RecordingSpot)
    if source in {"user_upload", "hub_2027"}:
        q = q.filter(RecordingSpot.source_type == source)

    rows = q.order_by(RecordingSpot.created_at.desc()).all()
    items = [_to_spot_out(s, lat, lng) for s in rows]

    if lat is not None and lng is not None:
        items.sort(key=lambda x: x.distance_km if x.distance_km is not None else 99999.0)
    else:
        items.sort(key=lambda x: (0 if x.source_type == "user_upload" else 1, -x.id))
    return items


@app.get("/api/spots/search", response_model=VillageSearchResponse)
def search_by_village(
    q: str = Query(..., min_length=1, max_length=120),
    radius_km: float = Query(default=65.0, gt=1.0, le=300.0),
    db: Session = Depends(get_db),
):
    """
    Search village-by-village:
    - Automatically removes expired completed uploads first
    - Finds matching village(s) + nearby villages within radius_km sorted by real distance
    """
    ensure_db_initialized()
    cleanup_expired_uploads(db)

    term = q.strip().lower()
    all_rows = db.query(RecordingSpot).all()

    matched_rows = [
        r
        for r in all_rows
        if term in (r.village_name or "").lower()
        or term in (r.district or "").lower()
        or term in (r.source_note or "").lower()
    ]

    if not matched_rows:
        return VillageSearchResponse(query=q.strip(), anchor_village=None, matched=[], nearby=[])

    matched_rows.sort(
        key=lambda r: (
            0 if term in (r.village_name or "").lower() else 1,
            0 if r.source_type == "user_upload" else 1,
        )
    )
    anchor = matched_rows[0]
    matched_ids = {r.id for r in matched_rows}

    matched_out = [_to_spot_out(r, anchor.latitude, anchor.longitude) for r in matched_rows]

    nearby_out: list[SpotOut] = []
    for r in all_rows:
        if r.id in matched_ids:
            continue
        dist = round(haversine_km(anchor.latitude, anchor.longitude, r.latitude, r.longitude), 1)
        if dist <= radius_km:
            nearby_out.append(_to_spot_out(r, anchor.latitude, anchor.longitude))

    nearby_out.sort(key=lambda x: x.distance_km if x.distance_km is not None else 99999.0)

    return VillageSearchResponse(
        query=q.strip(),
        anchor_village=anchor.village_name,
        matched=matched_out,
        nearby=nearby_out,
    )


@app.post("/api/spots", response_model=SpotOut, status_code=201)
def upload_spot(
    payload: SpotUploadCreate,
    request: Request,
    db: Session = Depends(get_db),
):
    """
    Open mobile camera upload (no login required):
    Village Name + Start Time + Duration (Auto-Remove) + Camera Photo + Exact Current Location.
    """
    ensure_db_initialized()
    cleanup_expired_uploads(db)

    ip = get_client_ip(request)
    rate_limiter.check(f"upload:{ip}", max_requests=12, window_seconds=600)

    # Reject overly imprecise GPS (> 250m) so visitors always reach the exact village stage
    if payload.gps_accuracy_meters is not None and payload.gps_accuracy_meters > 250:
        raise HTTPException(
            status_code=400,
            detail="GPS లొకేషన్ ఖచ్చితంగా లేదు (±250m కంటే ఎక్కువ). ఆరుబయట నిలబడి Exact Location మళ్ళీ తీయండి. (GPS accuracy too low — please refresh exact location outdoors.)",
        )

    try:
        img_bundle = decode_and_validate_camera_image(payload.photo_base64)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    existing_uploads = (
        db.query(RecordingSpot)
        .filter(RecordingSpot.image_sha256.isnot(None))
        .all()
    )
    for prev in existing_uploads:
        if prev.image_sha256 == img_bundle.sha256 or (
            prev.image_dhash
            and dhash_hamming_distance(prev.image_dhash, img_bundle.dhash)
            <= DUPLICATE_DHASH_THRESHOLD
        ):
            raise HTTPException(
                status_code=409,
                detail="ఈ ఫోటో ఇప్పటికే అప్‌లోడ్ చేయబడింది. కొత్త కెమెరా ఫోటో తీయండి. (Duplicate photo detected.)",
            )

    photo_url, _provider = store_event_photo(img_bundle.jpeg_bytes, prefix="rd2027")
    expires_at = compute_event_expiry_utc(payload.start_time, AUTO_REMOVE_HOURS)
    formatted_village = format_bilingual_village_name(payload.village_name)

    spot = RecordingSpot(
        village_name=formatted_village,
        district=None,
        year=2027,
        start_time=payload.start_time,
        duration_hours=AUTO_REMOVE_HOURS,
        expires_at=expires_at,
        latitude=payload.latitude,
        longitude=payload.longitude,
        gps_accuracy_meters=payload.gps_accuracy_meters,
        photo_url=photo_url,
        image_sha256=img_bundle.sha256,
        image_dhash=img_bundle.dhash,
        source_type="user_upload",
        source_note="Camera Verified Upload • Auto-Removes in 3 hrs",
        captured_at=payload.captured_at,
    )
    db.add(spot)
    db.commit()
    db.refresh(spot)

    # Trigger YouTube-style mobile Web Push notifications to all opted-in devices
    try:
        send_new_spot_push_notifications(db, spot)
    except Exception:
        pass

    return _to_spot_out(spot)


# --- Mobile Web Push Notification Endpoints (No phone number / No login) ---
@app.get("/api/push/vapid-public-key")
def get_vapid_public_key(db: Session = Depends(get_db)):
    ensure_db_initialized()
    sub_count = db.query(func.count(PushSubscription.id)).scalar() or 0
    return {
        "enabled": bool(settings.VAPID_PUBLIC_KEY and settings.VAPID_PRIVATE_KEY),
        "public_key": settings.VAPID_PUBLIC_KEY,
        "subscribers": sub_count,
    }


@app.post("/api/push/subscribe", status_code=201)
def subscribe_push(
    payload: PushSubscribePayload,
    request: Request,
    db: Session = Depends(get_db),
):
    ensure_db_initialized()
    existing = (
        db.query(PushSubscription)
        .filter(PushSubscription.endpoint == payload.endpoint)
        .first()
    )
    ua = (request.headers.get("user-agent") or "")[:300]
    if existing:
        existing.p256dh = payload.keys.p256dh
        existing.auth = payload.keys.auth
        existing.user_agent = ua
    else:
        db.add(
            PushSubscription(
                endpoint=payload.endpoint,
                p256dh=payload.keys.p256dh,
                auth=payload.keys.auth,
                user_agent=ua,
            )
        )
    db.commit()
    return {"status": "subscribed"}


@app.post("/api/push/unsubscribe")
def unsubscribe_push(payload: PushUnsubscribePayload, db: Session = Depends(get_db)):
    ensure_db_initialized()
    db.query(PushSubscription).filter(
        PushSubscription.endpoint == payload.endpoint
    ).delete()
    db.commit()
    return {"status": "unsubscribed"}


# Serve built Vite SPA fallback if requests reach FastAPI directly
_REPO_ROOT = Path(__file__).resolve().parent.parent.parent
_FRONTEND_DIST = _REPO_ROOT / "frontend" / "dist"
_PUBLIC_DIR = _REPO_ROOT / "public"
_STATIC_ROOT = _PUBLIC_DIR if (_PUBLIC_DIR / "index.html").exists() else _FRONTEND_DIST

if (_STATIC_ROOT / "assets").exists():
    app.mount("/assets", StaticFiles(directory=str(_STATIC_ROOT / "assets")), name="spa-assets")
if (_STATIC_ROOT / "images").exists():
    app.mount("/images", StaticFiles(directory=str(_STATIC_ROOT / "images")), name="spa-images")


@app.get("/sw.js", include_in_schema=False)
def serve_service_worker():
    sw_file = _STATIC_ROOT / "sw.js"
    if sw_file.exists():
        return FileResponse(
            str(sw_file),
            media_type="application/javascript",
            headers={
                "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
                "Service-Worker-Allowed": "/",
            },
        )
    raise HTTPException(status_code=404, detail="Service worker not found")


@app.get("/manifest.json", include_in_schema=False)
def serve_manifest():
    mf = _STATIC_ROOT / "manifest.json"
    if mf.exists():
        return FileResponse(str(mf), media_type="application/manifest+json")
    raise HTTPException(status_code=404, detail="Manifest not found")


@app.get("/", include_in_schema=False)
def serve_spa_root():
    index_file = _STATIC_ROOT / "index.html"
    if index_file.exists():
        html_bytes = index_file.read_bytes()
        content_etag = hashlib.md5(html_bytes).hexdigest()
        return HTMLResponse(
            content=html_bytes.decode("utf-8"),
            headers={
                "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
                "Pragma": "no-cache",
                "Expires": "0",
                "ETag": f'"{content_etag}"',
            },
        )
    return {"status": "ok", "message": "Sankranti 2027 Recording Dance API"}
