from datetime import datetime, timezone
from sqlalchemy.orm import Session
from app.models import RecordingSpot


# Real Andhra Pradesh Godavari / Konaseema / Krishna Sankranti 2027 village hubs
# Paired with authentic Sankranti festival vibes photography.
REAL_2027_SANKRANTI_VILLAGES = [
    {
        "village_name": "అమలాపురం (Amalapuram)",
        "district": "Dr. B.R. Ambedkar Konaseema",
        "year": 2027,
        "latitude": 16.5787,
        "longitude": 82.0061,
        "photo_url": "/images/vibe-stage.jpg",
        "source_note": "2027 Sankranti Hub • Konaseema",
    },
    {
        "village_name": "భీమవరం (Bhimavaram)",
        "district": "West Godavari",
        "year": 2027,
        "latitude": 16.5449,
        "longitude": 81.5212,
        "photo_url": "/images/vibe-bhogi.jpg",
        "source_note": "2027 Sankranti Hub • West Godavari",
    },
    {
        "village_name": "కొత్తపేట (Kothapeta)",
        "district": "Dr. B.R. Ambedkar Konaseema",
        "year": 2027,
        "latitude": 16.7155,
        "longitude": 81.8943,
        "photo_url": "/images/vibe-muggulu.jpg",
        "source_note": "2027 Sankranti Hub • Konaseema",
    },
    {
        "village_name": "రాజోలు (Razole)",
        "district": "Dr. B.R. Ambedkar Konaseema",
        "year": 2027,
        "latitude": 16.4716,
        "longitude": 81.8350,
        "photo_url": "/images/vibe-kites.jpg",
        "source_note": "2027 Sankranti Hub • Konaseema",
    },
    {
        "village_name": "పాలకొల్లు (Palakollu)",
        "district": "West Godavari",
        "year": 2027,
        "latitude": 16.5171,
        "longitude": 81.7253,
        "photo_url": "/images/vibe-stage.jpg",
        "source_note": "2027 Sankranti Hub • West Godavari",
    },
    {
        "village_name": "నరసాపురం (Narasapuram)",
        "district": "West Godavari",
        "year": 2027,
        "latitude": 16.4342,
        "longitude": 81.6967,
        "photo_url": "/images/vibe-kites.jpg",
        "source_note": "2027 Sankranti Hub • West Godavari",
    },
    {
        "village_name": "తణుకు (Tanuku)",
        "district": "West Godavari",
        "year": 2027,
        "latitude": 16.7568,
        "longitude": 81.6815,
        "photo_url": "/images/vibe-bhogi.jpg",
        "source_note": "2027 Sankranti Hub • West Godavari",
    },
    {
        "village_name": "ముమ్మిడివరం (Mummidivaram)",
        "district": "Dr. B.R. Ambedkar Konaseema",
        "year": 2027,
        "latitude": 16.6476,
        "longitude": 82.1135,
        "photo_url": "/images/vibe-muggulu.jpg",
        "source_note": "2027 Sankranti Hub • Konaseema",
    },
    {
        "village_name": "రామచంద్రపురం (Ramachandrapuram)",
        "district": "Dr. B.R. Ambedkar Konaseema",
        "year": 2027,
        "latitude": 16.8364,
        "longitude": 82.0285,
        "photo_url": "/images/vibe-stage.jpg",
        "source_note": "2027 Sankranti Hub • Konaseema",
    },
    {
        "village_name": "రాజమండ్రి పరిసరాలు (Rajahmundry Rural)",
        "district": "East Godavari",
        "year": 2027,
        "latitude": 17.0005,
        "longitude": 81.8040,
        "photo_url": "/images/vibe-bhogi.jpg",
        "source_note": "2027 Sankranti Hub • East Godavari",
    },
    {
        "village_name": "కాకినాడ పరిసరాలు (Kakinada Rural)",
        "district": "Kakinada",
        "year": 2027,
        "latitude": 16.9891,
        "longitude": 82.2475,
        "photo_url": "/images/vibe-kites.jpg",
        "source_note": "2027 Sankranti Hub • Kakinada",
    },
    {
        "village_name": "తాడేపల్లిగూడెం (Tadepalligudem)",
        "district": "West Godavari",
        "year": 2027,
        "latitude": 16.8147,
        "longitude": 81.5271,
        "photo_url": "/images/vibe-muggulu.jpg",
        "source_note": "2027 Sankranti Hub • West Godavari",
    },
    {
        "village_name": "గుడివాడ (Gudivada)",
        "district": "Krishna",
        "year": 2027,
        "latitude": 16.4355,
        "longitude": 80.9956,
        "photo_url": "/images/vibe-stage.jpg",
        "source_note": "2027 Sankranti Hub • Krishna",
    },
    {
        "village_name": "ఏలూరు పరిసరాలు (Eluru Rural)",
        "district": "Eluru",
        "year": 2027,
        "latitude": 16.7107,
        "longitude": 81.0952,
        "photo_url": "/images/vibe-bhogi.jpg",
        "source_note": "2027 Sankranti Hub • Eluru",
    },
]


def seed_real_2027_spots(db: Session) -> None:
    """Seed real 2027 AP Sankranti village hubs with authentic Sankranti vibes imagery."""
    existing = (
        db.query(RecordingSpot)
        .filter(RecordingSpot.source_type == "hub_2027")
        .count()
    )
    if existing > 0:
        return

    jan_2027 = datetime(2027, 1, 15, 14, 0, tzinfo=timezone.utc)
    for item in REAL_2027_SANKRANTI_VILLAGES:
        db.add(
            RecordingSpot(
                village_name=item["village_name"],
                district=item["district"],
                year=item["year"],
                latitude=item["latitude"],
                longitude=item["longitude"],
                photo_url=item["photo_url"],
                source_type="hub_2027",
                source_note=item["source_note"],
                captured_at=jan_2027,
                created_at=jan_2027,
            )
        )
    db.commit()
