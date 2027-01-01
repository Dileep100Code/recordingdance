import base64
from datetime import datetime, timedelta, timezone
import io
import os
import sys

from fastapi.testclient import TestClient
from PIL import Image

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
import app.main as main_mod
from app.database import SessionLocal
from app.main import app
from app.models import RecordingSpot
from app.telugu import format_bilingual_village_name


def _make_camera_jpeg_b64(seed_offset: int = 0) -> str:
    img = Image.new("RGB", (640, 480), color=(255, 115 + seed_offset, 35))
    for x in range(0, 640, 16):
        for y in range(0, 480, 16):
            img.putpixel((x, y), ((x + seed_offset * 19) % 255, (y + seed_offset * 31) % 255, 200))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=88)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def run_all_tests() -> None:
    assert format_bilingual_village_name("Kovvur") == "కొవ్వూరు (Kovvur)"
    assert format_bilingual_village_name("bhimavaram") == "భీమవరం (Bhimavaram)"

    orig_unlock = main_mod.UPLOAD_UNLOCK_IST

    with TestClient(app) as client:
        # 1. ZERO fake/seeded data!
        spots = client.get("/api/spots").json()
        assert len(spots) == 0, f"Expected 0 fake spots, got {len(spots)}"

        # 2. Verify locked state BEFORE Jan 14, 2027 11:00 AM IST
        assert orig_unlock.year == 2027 and orig_unlock.month == 1 and orig_unlock.day == 14 and orig_unlock.hour == 11
        st_locked = client.get("/api/upload-status").json()
        assert st_locked["upload_open"] is False, st_locked
        assert st_locked["seconds_remaining"] > 0

        now_iso = datetime.now(timezone.utc).isoformat()
        payload = {
            "village_name": "Kovvur",
            "start_time": "20:00",
            "latitude": 17.0124,
            "longitude": 81.7279,
            "gps_accuracy_meters": 12.0,
            "photo_base64": _make_camera_jpeg_b64(seed_offset=11),
            "captured_at": now_iso,
            "capture_source": "live_camera_stream",
        }
        # Attempting upload before Jan 14 11:00 AM IST must be rejected with 403
        locked_res = client.post("/api/spots", json=payload)
        assert locked_res.status_code == 403, locked_res.text

        # 3. Simulate reaching Jan 14, 2027 11:00 AM IST -> automatic unlock!
        try:
            main_mod.UPLOAD_UNLOCK_IST = datetime.now(main_mod.IST_TZ) - timedelta(seconds=5)
            st_open = client.get("/api/upload-status").json()
            assert st_open["upload_open"] is True
            assert st_open["seconds_remaining"] == 0

            # Weak GPS (>250m) still rejected
            assert client.post("/api/spots", json={**payload, "gps_accuracy_meters": 450.0}).status_code == 400

            # Real upload succeeds automatically!
            up = client.post("/api/spots", json=payload)
            assert up.status_code == 201, up.text
            created = up.json()
            assert created["village_name"] == "కొవ్వూరు (Kovvur)"
            assert created["duration_hours"] == 3
            assert len(client.get("/api/spots").json()) == 1

            # Duplicate photo rejected
            assert client.post("/api/spots", json=payload).status_code == 409

            # Auto-expiry removes completed spot after 3 hours
            db = SessionLocal()
            try:
                row = db.query(RecordingSpot).filter(RecordingSpot.id == created["id"]).first()
                row.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
                db.commit()
            finally:
                db.close()

            assert len(client.get("/api/spots").json()) == 0
        finally:
            main_mod.UPLOAD_UNLOCK_IST = orig_unlock

        # 4. Web Push Subscription endpoints still work cleanly
        vk = client.get("/api/push/vapid-public-key")
        assert vk.status_code == 200 and "public_key" in vk.json()

    print("ALL_ZERO_FAKE_AND_JAN14_11AM_TIMER_TESTS_PASSED")


if __name__ == "__main__":
    run_all_tests()
