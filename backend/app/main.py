import base64
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
import hashlib
from pathlib import Path
from typing import Optional
import uuid

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, Response
from fastapi.staticfiles import StaticFiles
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.anti_fake import (
    decode_and_validate_camera_image,
    haversine_km,
)
from app.config import IS_VERCEL, TRAFFIC_UPLOAD_DIR, UPLOAD_DIR, settings
from app.database import Base, SessionLocal, engine, get_db
from app.models import PushSubscription, RecordingSpot, TrafficAlert
from app.push import send_new_spot_push_notifications
from app.schemas import (
    PushSubscribePayload,
    PushUnsubscribePayload,
    SpotOut,
    SpotUploadCreate,
    TrafficAlertCreate,
    TrafficAlertOut,
    TrafficCheckResponse,
    VillageSearchResponse,
)
from app.security import get_client_ip, rate_limiter
from app.seed import remove_non_user_seeded_spots
from app.storage import store_event_photo
from app.telugu import format_bilingual_village_name


IST_TZ = timezone(timedelta(hours=5, minutes=30))
AUTO_REMOVE_HOURS = 2
DUPLICATE_LOCATION_RADIUS_METERS = 200.0
DUPLICATE_TRAFFIC_RADIUS_METERS = 150.0
MAX_TRAFFIC_VIDEO_SECONDS = 20
MAX_TRAFFIC_VIDEO_BYTES = 3_800_000  # ~3.8 MB cap for fast rural 4G & Vercel limits

# Exact automatic release time: January 14, 2027 at 11:00:00 AM IST
UPLOAD_UNLOCK_IST = datetime(2027, 1, 14, 11, 0, 0, tzinfo=IST_TZ)

_initialized = False


def ensure_db_initialized() -> None:
    global _initialized
    if _initialized:
        return
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        remove_non_user_seeded_spots(db)
    finally:
        db.close()
    _initialized = True


def get_upload_window_status() -> dict:
    now_ist = datetime.now(IST_TZ)
    remaining = int((UPLOAD_UNLOCK_IST - now_ist).total_seconds())
    is_open = remaining <= 0
    return {
        "upload_open": is_open,
        "unlock_at_iso": UPLOAD_UNLOCK_IST.isoformat(),
        "server_now_iso": now_ist.isoformat(),
        "seconds_remaining": max(0, remaining),
        "unlock_label_en": "Jan 14, 2027 at 11:00 AM IST",
        "unlock_label_te": "జనవరి 14, 2027 ఉదయం 11:00 గంటలకు",
    }


def cleanup_expired_uploads(db: Session) -> int:
    """
    Automatically remove completed user-uploaded recording dance events
    once their 2-hour window has passed, so visitors never waste a trip.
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


def cleanup_expired_traffic_alerts(db: Session) -> int:
    """Automatically remove expired traffic alerts (after 2 hours) and free disk files."""
    now_utc = datetime.now(timezone.utc)
    rows = db.query(TrafficAlert).all()
    removed = 0
    for row in rows:
        exp = (
            row.expires_at
            if row.expires_at.tzinfo is not None
            else row.expires_at.replace(tzinfo=timezone.utc)
        )
        if exp <= now_utc:
            if row.video_path:
                try:
                    Path(row.video_path).unlink(missing_ok=True)
                except Exception:
                    pass
            db.delete(row)
            removed += 1
    if removed > 0:
        db.commit()
    return removed


def _to_traffic_out(
    alert: TrafficAlert,
    ref_lat: Optional[float] = None,
    ref_lng: Optional[float] = None,
) -> TrafficAlertOut:
    dist_m = None
    dist_km = None
    if ref_lat is not None and ref_lng is not None:
        raw_km = haversine_km(ref_lat, ref_lng, alert.latitude, alert.longitude)
        dist_km = round(raw_km, 2)
        dist_m = int(round(raw_km * 1000.0))
    return TrafficAlertOut(
        id=alert.id,
        location_label=alert.location_label,
        severity=alert.severity,
        duration_seconds=alert.duration_seconds,
        latitude=alert.latitude,
        longitude=alert.longitude,
        gps_accuracy_meters=alert.gps_accuracy_meters,
        video_url=f"/api/traffic-alerts/{alert.id}/video",
        video_mime=alert.video_mime,
        distance_meters=dist_m,
        distance_km=dist_km,
        expires_at=alert.expires_at,
        created_at=alert.created_at,
    )


def compute_event_expiry_utc(start_time_hhmm: str, duration_hours: int) -> datetime:
    now_ist = datetime.now(IST_TZ)
    hour, minute = [int(p) for p in start_time_hhmm.split(":")]
    start_ist = now_ist.replace(hour=hour, minute=minute, second=0, microsecond=0)
    end_ist = start_ist + timedelta(hours=duration_hours)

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
    version="3.0.0",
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


@app.get("/api/upload-status")
def upload_status():
    """Authoritative server timer for the Jan 14, 2027 11:00 AM IST automatic upload unlock."""
    return get_upload_window_status()


@app.get("/api/health")
def health(db: Session = Depends(get_db)):
    ensure_db_initialized()
    cleanup_expired_uploads(db)
    total = (
        db.query(func.count(RecordingSpot.id))
        .filter(RecordingSpot.source_type == "user_upload")
        .scalar()
        or 0
    )
    return {
        "status": "ok",
        "festival_year": 2027,
        "total_spots": total,
        "user_uploads": total,
        **get_upload_window_status(),
    }


@app.get("/api/spots", response_model=list[SpotOut])
def list_spots(
    lat: Optional[float] = Query(default=None, ge=-90.0, le=90.0),
    lng: Optional[float] = Query(default=None, ge=-180.0, le=180.0),
    db: Session = Depends(get_db),
):
    """Returns ONLY genuine active user-uploaded 2027 spots (zero fake data; expired uploads auto-removed)."""
    ensure_db_initialized()
    cleanup_expired_uploads(db)

    rows = (
        db.query(RecordingSpot)
        .filter(RecordingSpot.source_type == "user_upload")
        .order_by(RecordingSpot.created_at.desc())
        .all()
    )
    items = [_to_spot_out(s, lat, lng) for s in rows]

    if lat is not None and lng is not None:
        items.sort(key=lambda x: x.distance_km if x.distance_km is not None else 99999.0)
    return items


@app.get("/api/spots/search", response_model=VillageSearchResponse)
def search_by_village(
    q: str = Query(..., min_length=1, max_length=120),
    radius_km: float = Query(default=65.0, gt=1.0, le=300.0),
    db: Session = Depends(get_db),
):
    """Search real uploaded spots village-by-village + nearby uploaded villages sorted by km."""
    ensure_db_initialized()
    cleanup_expired_uploads(db)

    term = q.strip().lower()
    all_rows = (
        db.query(RecordingSpot)
        .filter(RecordingSpot.source_type == "user_upload")
        .all()
    )

    matched_rows = [
        r
        for r in all_rows
        if term in (r.village_name or "").lower()
        or term in (r.district or "").lower()
        or term in (r.source_note or "").lower()
    ]

    if not matched_rows:
        return VillageSearchResponse(query=q.strip(), anchor_village=None, matched=[], nearby=[])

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
    Open mobile camera upload — automatically unlocks at Jan 14, 2027 11:00 AM IST.
    """
    ensure_db_initialized()
    cleanup_expired_uploads(db)

    # Authoritative server-side unlock check (automatically opens at exact Jan 14 2027 11:00 AM IST)
    window = get_upload_window_status()
    if not window["upload_open"]:
        raise HTTPException(
            status_code=403,
            detail="అప్‌లోడ్స్ జనవరి 14, 2027 ఉదయం 11:00 గంటలకు ఆటోమేటిక్‌గా ప్రారంభమవుతాయి. (Uploads automatically open on Jan 14, 2027 at 11:00 AM IST.)",
        )

    ip = get_client_ip(request)
    rate_limiter.check(f"upload:{ip}", max_requests=12, window_seconds=600)

    if payload.gps_accuracy_meters is not None and payload.gps_accuracy_meters > 250:
        raise HTTPException(
            status_code=400,
            detail="GPS లొకేషన్ ఖచ్చితంగా లేదు (±250m కంటే ఎక్కువ). ఆరుబయట నిలబడి Exact Location మళ్ళీ తీయండి. (GPS accuracy too low — please refresh exact location outdoors.)",
        )

    # Detect duplicate strictly by active GPS location (within 200m), NOT by image,
    # before processing/storing the photo so database storage is never wasted.
    active_spots = (
        db.query(RecordingSpot)
        .filter(RecordingSpot.source_type == "user_upload")
        .all()
    )
    for existing in active_spots:
        dist_m = haversine_km(
            payload.latitude, payload.longitude, existing.latitude, existing.longitude
        ) * 1000.0
        if dist_m <= DUPLICATE_LOCATION_RADIUS_METERS:
            raise HTTPException(
                status_code=409,
                detail=f"ఈ లొకేషన్ ఇప్పటికే యాడ్ చేయబడింది — {existing.village_name} (This location is already added! Check the Visit list.)",
            )

    try:
        img_bundle = decode_and_validate_camera_image(payload.photo_base64)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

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
        source_note="Camera Verified Upload • Auto-Removes in 2 hrs",
        captured_at=payload.captured_at,
    )
    db.add(spot)
    db.commit()
    db.refresh(spot)

    try:
        send_new_spot_push_notifications(db, spot)
    except Exception:
        pass

    return _to_spot_out(spot)


# --- Traffic Alert 20-Second Video & 300-Meter Check Endpoints ---
@app.get("/api/traffic-alerts", response_model=list[TrafficAlertOut])
def list_traffic_alerts(
    lat: Optional[float] = Query(default=None, ge=-90.0, le=90.0),
    lng: Optional[float] = Query(default=None, ge=-180.0, le=180.0),
    db: Session = Depends(get_db),
):
    ensure_db_initialized()
    cleanup_expired_traffic_alerts(db)
    rows = db.query(TrafficAlert).order_by(TrafficAlert.created_at.desc()).all()
    items = [_to_traffic_out(r, lat, lng) for r in rows]
    if lat is not None and lng is not None:
        items.sort(key=lambda x: x.distance_meters if x.distance_meters is not None else 9999999)
    return items


@app.get("/api/traffic-alerts/check", response_model=TrafficCheckResponse)
def check_traffic_near_location(
    lat: float = Query(..., ge=-90.0, le=90.0),
    lng: float = Query(..., ge=-180.0, le=180.0),
    radius_m: int = Query(default=7000, ge=50, le=25000),
    db: Session = Depends(get_db),
):
    """
    Verify if there is any active traffic alert within 7 km (7000m) of a target location.
    Reports exact kilometer distance and live traffic alert video URL.
    """
    ensure_db_initialized()
    cleanup_expired_traffic_alerts(db)

    rows = db.query(TrafficAlert).all()
    nearby: list[TrafficAlertOut] = []
    for row in rows:
        dist_m = int(round(haversine_km(lat, lng, row.latitude, row.longitude) * 1000.0))
        if dist_m <= radius_m:
            nearby.append(_to_traffic_out(row, lat, lng))

    nearby.sort(key=lambda x: x.distance_meters if x.distance_meters is not None else 999999)
    return TrafficCheckResponse(
        has_traffic_alert=len(nearby) > 0,
        radius_meters=radius_m,
        radius_km=round(radius_m / 1000.0, 2),
        alerts=nearby,
    )


@app.post("/api/traffic-alerts", response_model=TrafficAlertOut, status_code=201)
def create_traffic_alert(
    payload: TrafficAlertCreate,
    request: Request,
    db: Session = Depends(get_db),
):
    """
    Upload a live camera 20-second max traffic alert video with exact GPS location.
    Deduplicates by GPS proximity (within 150m) so database storage isn't wasted.
    """
    ensure_db_initialized()
    cleanup_expired_traffic_alerts(db)

    ip = get_client_ip(request)
    rate_limiter.check(f"traffic:{ip}", max_requests=10, window_seconds=600)

    if payload.duration_seconds > MAX_TRAFFIC_VIDEO_SECONDS:
        raise HTTPException(
            status_code=400,
            detail="వీడియో గరిష్టంగా 20 సెకన్లు మాత్రమే ఉండాలి (Video limit is 20 seconds max).",
        )

    if payload.gps_accuracy_meters is not None and payload.gps_accuracy_meters > 250:
        raise HTTPException(
            status_code=400,
            detail="GPS లొకేషన్ ఖచ్చితంగా లేదు (±250m కంటే ఎక్కువ). ఆరుబయట నిలబడి Exact Location మళ్ళీ తీయండి.",
        )

    # Deduplicate active traffic alerts by GPS location (within 150m) BEFORE saving video bytes
    active_alerts = db.query(TrafficAlert).all()
    for existing in active_alerts:
        dist_m = haversine_km(
            payload.latitude, payload.longitude, existing.latitude, existing.longitude
        ) * 1000.0
        if dist_m <= DUPLICATE_TRAFFIC_RADIUS_METERS:
            raise HTTPException(
                status_code=409,
                detail=f"ఈ ప్రదేశంలో ట్రాఫిక్ అలర్ట్ ఇప్పటికే యాడ్ చేయబడింది — {existing.location_label} (Traffic alert already active here!)",
            )

    raw_b64 = payload.video_base64.strip()
    if "," in raw_b64 and raw_b64.startswith("data:"):
        raw_b64 = raw_b64.split(",", 1)[1]

    try:
        video_bytes = base64.b64decode(raw_b64, validate=True)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid recorded video encoding.")

    if len(video_bytes) > MAX_TRAFFIC_VIDEO_BYTES:
        raise HTTPException(
            status_code=400,
            detail="Recorded video is too large (max ~3.8 MB / 20 seconds).",
        )
    if len(video_bytes) < 1000:
        raise HTTPException(status_code=400, detail="Recorded video is empty or corrupted.")

    mime = (payload.video_mime or "video/webm").split(";")[0].strip().lower()
    if mime not in {"video/webm", "video/mp4", "video/quicktime"}:
        mime = "video/webm"

    video_path_str = None
    stored_b64 = None
    if IS_VERCEL:
        stored_b64 = raw_b64
    else:
        ext = "mp4" if "mp4" in mime else "webm"
        dest = TRAFFIC_UPLOAD_DIR / f"traffic_{uuid.uuid4().hex[:12]}.{ext}"
        dest.write_bytes(video_bytes)
        video_path_str = str(dest)

    expires_at = datetime.now(timezone.utc) + timedelta(hours=AUTO_REMOVE_HOURS)
    formatted_label = format_bilingual_village_name(payload.location_label)

    alert = TrafficAlert(
        location_label=formatted_label,
        severity=payload.severity,
        duration_seconds=payload.duration_seconds,
        latitude=payload.latitude,
        longitude=payload.longitude,
        gps_accuracy_meters=payload.gps_accuracy_meters,
        video_mime=mime,
        video_path=video_path_str,
        video_base64=stored_b64,
        expires_at=expires_at,
    )
    db.add(alert)
    db.commit()
    db.refresh(alert)
    return _to_traffic_out(alert)


@app.get("/api/traffic-alerts/{alert_id}/video")
def stream_traffic_video(alert_id: int, db: Session = Depends(get_db)):
    ensure_db_initialized()
    cleanup_expired_traffic_alerts(db)
    alert = db.query(TrafficAlert).filter(TrafficAlert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Traffic alert video not found or expired.")

    if alert.video_path and Path(alert.video_path).exists():
        return FileResponse(
            alert.video_path,
            media_type=alert.video_mime or "video/webm",
            headers={"Cache-Control": "public, max-age=3600"},
        )
    if alert.video_base64:
        raw = base64.b64decode(alert.video_base64)
        return Response(
            content=raw,
            media_type=alert.video_mime or "video/webm",
            headers={
                "Accept-Ranges": "bytes",
                "Cache-Control": "public, max-age=3600",
            },
        )
    raise HTTPException(status_code=404, detail="Video payload unavailable.")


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
