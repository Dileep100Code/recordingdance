from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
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
from app.models import RecordingSpot
from app.schemas import SpotOut, SpotUploadCreate, VillageSearchResponse
from app.security import get_client_ip, rate_limiter
from app.seed import seed_real_2027_spots
from app.storage import store_event_photo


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


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ensure_db_initialized()
    yield


app = FastAPI(
    title="Sankranti 2027 Recording Dance — Visit & Upload API",
    version="2.2.0",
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
    """Returns the full list of 2027 recording dance locations (fresh user uploads first)."""
    ensure_db_initialized()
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
    - Finds villages matching the query
    - Automatically returns nearby villages within radius_km sorted by real distance
    """
    ensure_db_initialized()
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
    """Open mobile camera upload (no login required): Village Name + Camera Photo + Current Location."""
    ensure_db_initialized()
    ip = get_client_ip(request)
    rate_limiter.check(f"upload:{ip}", max_requests=12, window_seconds=600)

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

    spot = RecordingSpot(
        village_name=payload.village_name.strip(),
        district=None,
        year=2027,
        latitude=payload.latitude,
        longitude=payload.longitude,
        gps_accuracy_meters=payload.gps_accuracy_meters,
        photo_url=photo_url,
        image_sha256=img_bundle.sha256,
        image_dhash=img_bundle.dhash,
        source_type="user_upload",
        source_note="Camera Verified Upload",
        captured_at=payload.captured_at,
    )
    db.add(spot)
    db.commit()
    db.refresh(spot)
    return _to_spot_out(spot)


# Serve built Vite SPA fallback if requests reach FastAPI directly
_REPO_ROOT = Path(__file__).resolve().parent.parent.parent
_FRONTEND_DIST = _REPO_ROOT / "frontend" / "dist"
_PUBLIC_DIR = _REPO_ROOT / "public"
_STATIC_ROOT = _PUBLIC_DIR if (_PUBLIC_DIR / "index.html").exists() else _FRONTEND_DIST

if (_STATIC_ROOT / "assets").exists():
    app.mount("/assets", StaticFiles(directory=str(_STATIC_ROOT / "assets")), name="spa-assets")
if (_STATIC_ROOT / "images").exists():
    app.mount("/images", StaticFiles(directory=str(_STATIC_ROOT / "images")), name="spa-images")


@app.get("/", include_in_schema=False)
def serve_spa_root():
    index_file = _STATIC_ROOT / "index.html"
    if index_file.exists():
        return FileResponse(str(index_file))
    return {"status": "ok", "message": "Sankranti 2027 Recording Dance API"}
