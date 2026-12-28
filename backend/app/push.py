import json
from sqlalchemy.orm import Session
from pywebpush import WebPushException, webpush

from app.config import settings
from app.models import PushSubscription, RecordingSpot


def _format_12h(hhmm: str | None) -> str:
    if not hhmm or ":" not in hhmm:
        return ""
    h_str, m_str = hhmm.split(":", 1)
    h = int(h_str)
    suffix = "PM" if h >= 12 else "AM"
    h = h % 12 or 12
    return f"{h}:{m_str} {suffix}"


def send_new_spot_push_notifications(db: Session, spot: RecordingSpot) -> int:
    """
    Sends a YouTube-style mobile Web Push notification to all subscribed devices
    whenever a user uploads a new 2027 recording dance location.
    Automatically prunes expired (404/410) browser subscriptions.
    """
    if not settings.VAPID_PUBLIC_KEY or not settings.VAPID_PRIVATE_KEY:
        return 0

    subs = db.query(PushSubscription).all()
    if not subs:
        return 0

    time_str = _format_12h(spot.start_time)
    body_parts = []
    if time_str:
        body_parts.append(f"Start: {time_str}")
    body_parts.append("Tap to visit location • 3 గంటల్లో ఆటో-రిమూవ్")

    payload = json.dumps(
        {
            "title": f"🔥 New Recording Dance: {spot.village_name}",
            "body": " • ".join(body_parts),
            "icon": "/images/sankranti-logo.jpg",
            "badge": "/images/sankranti-logo.jpg",
            "image": spot.photo_url
            if (spot.photo_url and spot.photo_url.startswith("http"))
            else "/images/sankranti-logo.jpg",
            "tag": f"spot-{spot.id}",
            "spot_id": spot.id,
            "village_name": spot.village_name,
            "url": "/",
        }
    )

    sent_count = 0
    stale_ids: list[int] = []

    for sub in subs:
        try:
            webpush(
                subscription_info={
                    "endpoint": sub.endpoint,
                    "keys": {"p256dh": sub.p256dh, "auth": sub.auth},
                },
                data=payload,
                vapid_private_key=settings.VAPID_PRIVATE_KEY,
                vapid_claims={"sub": settings.VAPID_SUBJECT},
                ttl=3600,
            )
            sent_count += 1
        except WebPushException as exc:
            status_code = getattr(exc.response, "status_code", None)
            if status_code in {404, 410}:
                stale_ids.append(sub.id)
        except Exception:
            continue

    if stale_ids:
        db.query(PushSubscription).filter(PushSubscription.id.in_(stale_ids)).delete(
            synchronize_session=False
        )
        db.commit()

    return sent_count
