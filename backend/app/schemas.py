from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field


class SpotUploadCreate(BaseModel):
    village_name: str = Field(..., min_length=2, max_length=160)
    start_time: str = Field(..., pattern=r"^\d{2}:\d{2}$")
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    gps_accuracy_meters: Optional[float] = Field(default=None, ge=0.0, le=50000.0)
    photo_base64: str = Field(..., min_length=100)
    captured_at: datetime
    capture_source: Literal["live_camera_stream"] = "live_camera_stream"


class SpotOut(BaseModel):
    id: int
    village_name: str
    district: Optional[str] = None
    year: int
    start_time: Optional[str] = None
    duration_hours: int = 2
    expires_at: Optional[datetime] = None
    latitude: float
    longitude: float
    gps_accuracy_meters: Optional[float] = None
    photo_url: Optional[str] = None
    source_type: str
    source_note: Optional[str] = None
    distance_km: Optional[float] = None
    captured_at: datetime
    created_at: datetime

    model_config = {"from_attributes": True}


class VillageSearchResponse(BaseModel):
    query: str
    anchor_village: Optional[str] = None
    matched: list[SpotOut]
    nearby: list[SpotOut]


class PushKeys(BaseModel):
    p256dh: str = Field(..., min_length=10)
    auth: str = Field(..., min_length=6)


class PushSubscribePayload(BaseModel):
    endpoint: str = Field(..., min_length=10)
    keys: PushKeys


class PushUnsubscribePayload(BaseModel):
    endpoint: str = Field(..., min_length=10)


class TrafficAlertCreate(BaseModel):
    location_label: str = Field(..., min_length=2, max_length=160)
    severity: Literal["HEAVY", "MODERATE"] = "HEAVY"
    duration_seconds: int = Field(..., ge=1, le=20)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    gps_accuracy_meters: Optional[float] = Field(default=None, ge=0.0, le=50000.0)
    video_base64: str = Field(..., min_length=100)
    video_mime: str = Field(default="video/webm", max_length=64)


class TrafficAlertOut(BaseModel):
    id: int
    location_label: str
    severity: str
    duration_seconds: int
    latitude: float
    longitude: float
    gps_accuracy_meters: Optional[float] = None
    video_url: str
    video_mime: str
    distance_meters: Optional[int] = None
    distance_km: Optional[float] = None
    expires_at: datetime
    created_at: datetime


class TrafficCheckResponse(BaseModel):
    has_traffic_alert: bool
    radius_meters: int
    radius_km: float
    alerts: list[TrafficAlertOut]
