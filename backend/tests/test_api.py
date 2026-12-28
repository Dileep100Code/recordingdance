import base64
from datetime import datetime, timedelta, timezone
import io
import os
import sys

from fastapi.testclient import TestClient
from PIL import Image

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from app.database import SessionLocal
from app.main import app
from app.models import RecordingSpot


def _make_camera_jpeg_b64(seed_offset: int = 0) -> str:
    img = Image.new("RGB", (640, 480), color=(255, 115 + seed_offset, 35))
    for x in range(0, 640, 16):
        for y in range(0, 480, 16):
            img.putpixel((x, y), ((x + seed_offset * 19) % 255, (y + seed_offset * 31) % 255, 200))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=88)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def run_all_tests() -> None:
    with TestClient(app) as client:
        # 1. Default list returns all 14 real AP 2027 villages
        spots = client.get("/api/spots").json()
        assert len(spots) == 14, f"Expected 14 villages, got {len(spots)}"
        assert all(s["year"] == 2027 for s in spots)

        # 2. Village-by-village search returns matched village + nearby villages sorted by km
        sr = client.get("/api/spots/search", params={"q": "Bhimavaram"}).json()
        assert len(sr["matched"]) == 1
        assert len(sr["nearby"]) >= 4
        dists = [x["distance_km"] for x in sr["nearby"]]
        assert dists == sorted(dists)

        # 3. Reject weak/inaccurate GPS (> 250m) so visitors never get wrong pins
        now_iso = datetime.now(timezone.utc).isoformat()
        weak_payload = {
            "village_name": "కొవ్వూరు (Kovvur)",
            "start_time": "20:00",
            "duration_hours": 5,
            "latitude": 17.0124,
            "longitude": 81.7279,
            "gps_accuracy_meters": 450.0,
            "photo_base64": _make_camera_jpeg_b64(seed_offset=9),
            "captured_at": now_iso,
            "capture_source": "live_camera_stream",
        }
        assert client.post("/api/spots", json=weak_payload).status_code == 400

        # 4. Upload with Start Time + Duration + Exact GPS succeeds and sets expires_at
        payload = {**weak_payload, "gps_accuracy_meters": 12.0}
        up = client.post("/api/spots", json=payload)
        assert up.status_code == 201, up.text
        created = up.json()
        assert created["start_time"] == "20:00"
        assert created["duration_hours"] == 5
        assert created["expires_at"] is not None
        assert len(client.get("/api/spots").json()) == 15

        # Duplicate photo rejected
        assert client.post("/api/spots", json=payload).status_code == 409

        # 5. Auto-expiry check: expire the uploaded spot and confirm GET /api/spots auto-removes it!
        db = SessionLocal()
        try:
            row = db.query(RecordingSpot).filter(RecordingSpot.id == created["id"]).first()
            row.expires_at = datetime.now(timezone.utc) - timedelta(minutes=2)
            db.commit()
        finally:
            db.close()

        after_expiry = client.get("/api/spots").json()
        assert len(after_expiry) == 14, f"Expired spot was not auto-removed! count={len(after_expiry)}"
        assert all(s["id"] != created["id"] for s in after_expiry)

    print("ALL_2027_AUTO_EXPIRY_AND_EXACT_GPS_TESTS_PASSED")


if __name__ == "__main__":
    run_all_tests()
