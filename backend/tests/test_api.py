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
from app.models import RecordingSpot, TrafficAlert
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
        # 1. ZERO fake/seeded data
        assert len(client.get("/api/spots").json()) == 0

        # 2. Locked before Jan 14, 2027 11:00 AM IST
        st_locked = client.get("/api/upload-status").json()
        assert st_locked["upload_open"] is False

        now_iso = datetime.now(timezone.utc).isoformat()
        photo_a = _make_camera_jpeg_b64(seed_offset=11)
        photo_b = _make_camera_jpeg_b64(seed_offset=45)

        payload_loc1 = {
            "village_name": "Kovvur",
            "start_time": "20:00",
            "latitude": 17.0124,
            "longitude": 81.7279,
            "gps_accuracy_meters": 12.0,
            "photo_base64": photo_a,
            "captured_at": now_iso,
            "capture_source": "live_camera_stream",
        }
        assert client.post("/api/spots", json=payload_loc1).status_code == 403

        # 3. Simulate Jan 14, 2027 11:00 AM IST automatic unlock
        try:
            main_mod.UPLOAD_UNLOCK_IST = datetime.now(main_mod.IST_TZ) - timedelta(seconds=5)

            # Weak GPS (>250m) rejected
            assert client.post("/api/spots", json={**payload_loc1, "gps_accuracy_meters": 450.0}).status_code == 400

            # First upload at Location 1 succeeds (auto-removes in 2 hrs)
            up1 = client.post("/api/spots", json=payload_loc1)
            assert up1.status_code == 201, up1.text
            created1 = up1.json()
            assert created1["village_name"] == "కొవ్వూరు (Kovvur)"
            assert created1["duration_hours"] == 2
            assert len(client.get("/api/spots").json()) == 1

            # Second user at SAME location (~35m away) with DIFFERENT photo -> BLOCKED (409 already added!)
            same_loc_diff_photo = {
                **payload_loc1,
                "latitude": 17.0126,
                "longitude": 81.7281,
                "photo_base64": photo_b,
            }
            dup_loc = client.post("/api/spots", json=same_loc_diff_photo)
            assert dup_loc.status_code == 409, dup_loc.text
            assert "already added" in dup_loc.json()["detail"].lower()
            assert len(client.get("/api/spots").json()) == 1

            # User at DIFFERENT location (~15km away) even with SAME photo -> ALLOWED (detects by location, NOT image!)
            diff_loc_same_photo = {
                **payload_loc1,
                "village_name": "Rajahmundry",
                "latitude": 17.0005,
                "longitude": 81.8040,
                "photo_base64": photo_a,
            }
            up2 = client.post("/api/spots", json=diff_loc_same_photo)
            assert up2.status_code == 201, up2.text
            created2 = up2.json()
            assert len(client.get("/api/spots").json()) == 2

            # After 2-hour auto-expiry removes spots, database cleans up automatically
            db = SessionLocal()
            try:
                for sid in (created1["id"], created2["id"]):
                    row = db.query(RecordingSpot).filter(RecordingSpot.id == sid).first()
                    row.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
                db.commit()
            finally:
                db.close()

            assert len(client.get("/api/spots").json()) == 0
        finally:
            main_mod.UPLOAD_UNLOCK_IST = orig_unlock

        # 4. Traffic Alert: 20-second max video + exact GPS + 300-meter Visit check
        fake_webm_b64 = "data:video/webm;base64," + base64.b64encode(b"\x1a\x45\xdf\xa3" + b"0" * 4096).decode("ascii")
        # > 20s video rejected
        too_long = {
            "location_label": "Bhimavaram Bridge",
            "severity": "HEAVY",
            "duration_seconds": 25,
            "latitude": 16.5449,
            "longitude": 81.5212,
            "gps_accuracy_meters": 15.0,
            "video_base64": fake_webm_b64,
            "video_mime": "video/webm",
        }
        assert client.post("/api/traffic-alerts", json=too_long).status_code == 422

        # Valid 15s traffic alert succeeds
        valid_traffic = {**too_long, "duration_seconds": 15}
        tr = client.post("/api/traffic-alerts", json=valid_traffic)
        assert tr.status_code == 201, tr.text
        created_tr = tr.json()
        assert created_tr["duration_seconds"] == 15

        # Streamable video endpoint returns 200 OK binary bytes
        vid_res = client.get(created_tr["video_url"])
        assert vid_res.status_code == 200 and vid_res.headers["content-type"].startswith("video/webm")

        # Duplicate traffic alert within 150m blocked (409)
        assert client.post("/api/traffic-alerts", json=valid_traffic).status_code == 409

        # Visit location ~3.3 km away (within 7 km) -> has_traffic_alert == True with distance_km & video_url!
        near_check = client.get(
            "/api/traffic-alerts/check",
            params={"lat": 16.5749, "lng": 81.5212, "radius_m": 7000},
        ).json()
        assert near_check["has_traffic_alert"] is True, near_check
        assert near_check["radius_km"] == 7.0
        assert len(near_check["alerts"]) == 1
        assert 3.0 <= near_check["alerts"][0]["distance_km"] <= 3.6
        assert near_check["alerts"][0]["video_url"].endswith("/video")

        # Visit location ~11.1 km away (> 7 km) -> has_traffic_alert == False!
        far_check = client.get(
            "/api/traffic-alerts/check",
            params={"lat": 16.6449, "lng": 81.5212, "radius_m": 7000},
        ).json()
        assert far_check["has_traffic_alert"] is False, far_check
        assert len(far_check["alerts"]) == 0

        # Cleanup expired traffic alert
        db = SessionLocal()
        try:
            row = db.query(TrafficAlert).filter(TrafficAlert.id == created_tr["id"]).first()
            row.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
            db.commit()
        finally:
            db.close()
        assert len(client.get("/api/traffic-alerts").json()) == 0

    print("ALL_TRAFFIC_300M_AND_DEDUP_TESTS_PASSED")


if __name__ == "__main__":
    run_all_tests()
