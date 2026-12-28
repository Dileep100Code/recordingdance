import base64
import io
import uuid
import cloudinary
import cloudinary.uploader

from app.config import EVENT_UPLOAD_DIR, IS_VERCEL, settings


def store_event_photo(jpeg_bytes: bytes, prefix: str = "rd2027") -> tuple[str, str]:
    """
    Stores validated JPEG camera capture:
    - Cloudinary when credentials are configured
    - Compact inline data URL on Vercel serverless (never 404s across cold starts)
    - Local /uploads/events/ disk storage during local development
    """
    filename = f"{prefix}_{uuid.uuid4().hex[:14]}.jpg"

    if settings.cloudinary_enabled:
        cloudinary.config(
            cloud_name=settings.CLOUDINARY_CLOUD_NAME,
            api_key=settings.CLOUDINARY_API_KEY,
            api_secret=settings.CLOUDINARY_API_SECRET,
            secure=True,
        )
        result = cloudinary.uploader.upload(
            io.BytesIO(jpeg_bytes),
            folder="sankranti_2027/uploads",
            public_id=filename.replace(".jpg", ""),
            resource_type="image",
            format="jpg",
        )
        return result["secure_url"], "cloudinary"

    if IS_VERCEL:
        b64 = base64.b64encode(jpeg_bytes).decode("ascii")
        return f"data:image/jpeg;base64,{b64}", "inline"

    dest = EVENT_UPLOAD_DIR / filename
    dest.write_bytes(jpeg_bytes)
    return f"/uploads/events/{filename}", "local"
