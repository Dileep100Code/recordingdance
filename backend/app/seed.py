from sqlalchemy.orm import Session
from app.models import RecordingSpot


def remove_non_user_seeded_spots(db: Session) -> None:
    """
    Ensure ZERO fake or pre-seeded placeholder spots exist in the database.
    Only genuine real user camera uploads are displayed.
    """
    deleted = (
        db.query(RecordingSpot)
        .filter(RecordingSpot.source_type != "user_upload")
        .delete(synchronize_session=False)
    )
    if deleted:
        db.commit()
