from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, Float, Integer, String, Text
from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class RecordingSpot(Base):
    __tablename__ = "recording_spots"

    id = Column(Integer, primary_key=True, index=True)
    village_name = Column(String(160), nullable=False, index=True)
    district = Column(String(120), nullable=True, index=True)
    year = Column(Integer, nullable=False, default=2027, index=True)

    # Event timing & automatic removal after 2 hours
    start_time = Column(String(16), nullable=True)  # HH:MM (24h, e.g. "20:00")
    duration_hours = Column(Integer, nullable=False, default=2)
    expires_at = Column(DateTime(timezone=True), nullable=True, index=True)

    # Exact static current GPS coordinates captured at upload time
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    gps_accuracy_meters = Column(Float, nullable=True)

    # Camera photo URL or inline data URI on serverless
    photo_url = Column(Text, nullable=True)
    image_sha256 = Column(String(64), nullable=True, index=True)
    image_dhash = Column(String(32), nullable=True, index=True)

    # "user_upload" | "hub_2027"
    source_type = Column(String(32), nullable=False, default="user_upload", index=True)
    source_note = Column(String(255), nullable=True)

    captured_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class PushSubscription(Base):
    __tablename__ = "push_subscriptions"

    id = Column(Integer, primary_key=True, index=True)
    endpoint = Column(Text, unique=True, nullable=False)
    p256dh = Column(String(255), nullable=False)
    auth = Column(String(255), nullable=False)
    user_agent = Column(String(300), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class TrafficAlert(Base):
    __tablename__ = "traffic_alerts"

    id = Column(Integer, primary_key=True, index=True)
    location_label = Column(String(160), nullable=False, index=True)
    severity = Column(String(24), nullable=False, default="HEAVY")  # HEAVY | MODERATE
    duration_seconds = Column(Integer, nullable=False, default=10)

    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    gps_accuracy_meters = Column(Float, nullable=True)

    # Video stored on local disk (path) or base64 data on serverless, streamed via /api/traffic-alerts/{id}/video
    video_mime = Column(String(64), nullable=False, default="video/webm")
    video_path = Column(String(500), nullable=True)
    video_base64 = Column(Text, nullable=True)

    expires_at = Column(DateTime(timezone=True), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
