import base64
from datetime import datetime, timezone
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
        # 1. Default full list returns all 14 real AP 2027 villages
        spots = client.get("/api/spots").json()
        assert len(spots) == 14, f"Expected 14 villages, got {len(spots)}"
        assert all(s["year"] == 2027 for s in spots)

        # 2. Village-by-village search returns matched village + nearby villages sorted by km!
        sr = client.get("/api/spots/search", params={"q": "Bhimavaram"}).json()
        assert len(sr["matched"]) == 1
        assert "Bhimavaram" in sr["matched"][0]["village_name"]
        assert len(sr["nearby"]) >= 4, sr["nearby"]
        # Ensure nearby distances are strictly sorted ascending
        dists = [x["distance_km"] for x in sr["nearby"]]
        assert dists == sorted(dists), dists

        # 3. Upload without login: Village Name + Camera Photo + Current Location
        now_iso = datetime.now(timezone.utc).isoformat()
        payload = {
            "village_name": "కొవ్వూరు (Kovvur)",
            "latitude": 17.0124,
            "longitude": 81.7279,
            "gps_accuracy_meters": 14.0,
            "photo_base64": _make_camera_jpeg_b64(seed_offset=7),
            "captured_at": now_iso,
            "capture_source": "live_camera_stream",
        }
        up = client.post("/api/spots", json=payload)
        assert up.status_code == 201, up.text
        created = up.json()
        assert created["source_type"] == "user_upload"

        # Immediately visible at top of total list & discoverable by search
        assert len(client.get("/api/spots").json()) == 15
        kovvur_sr = client.get("/api/spots/search", params={"q": "Kovvur"}).json()
        assert len(kovvur_sr["matched"]) == 1
        assert len(kovvur_sr["nearby"]) >= 2

        # Duplicate photo rejected
        assert client.post("/api/spots", json=payload).status_code == 409

        # Cleanup test row
        db = SessionLocal()
        try:
            db.query(RecordingSpot).filter(RecordingSpot.id == created["id"]).delete()
            db.commit()
        finally:
            db.close()

    print("ALL_VILLAGE_SEARCH_AND_UPLOAD_TESTS_PASSED")


if __name__ == "__main__":
    run_all_tests()
