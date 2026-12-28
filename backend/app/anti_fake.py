import base64
from dataclasses import dataclass
import hashlib
import io
import math
from PIL import Image, ImageOps


MAX_IMAGE_BYTES = 12 * 1024 * 1024  # 12 MB
MIN_IMAGE_WIDTH = 300
MIN_IMAGE_HEIGHT = 200
DUPLICATE_DHASH_THRESHOLD = 6


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance in kilometers between two GPS points."""
    r = 6371.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = (
        math.sin(dphi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
    )
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def compute_dhash(img: Image.Image) -> str:
    """Compute a 64-bit perceptual difference hash (dHash) as a 16-char hex string."""
    gray = ImageOps.grayscale(img).resize((9, 8), Image.Resampling.LANCZOS)
    pixels = list(gray.getdata())
    bits = 0
    for row in range(8):
        offset = row * 9
        for col in range(8):
            bits = (bits << 1) | (1 if pixels[offset + col] > pixels[offset + col + 1] else 0)
    return f"{bits:016x}"


def dhash_hamming_distance(h1: str, h2: str) -> int:
    try:
        return (int(h1, 16) ^ int(h2, 16)).bit_count()
    except Exception:
        return 64


@dataclass
class VerifiedImageBundle:
    jpeg_bytes: bytes
    sha256: str
    dhash: str
    width: int
    height: int


def decode_and_validate_camera_image(photo_base64: str) -> VerifiedImageBundle:
    """
    Decode live camera capture, auto-fix EXIF portrait orientation,
    preserve full crisp clarity (up to 2048px, quality=92, 4:4:4 subsampling),
    and compute SHA-256 + perceptual dHash for duplicate detection.
    """
    raw_b64 = photo_base64.strip()
    if "," in raw_b64 and raw_b64.startswith("data:image/"):
        raw_b64 = raw_b64.split(",", 1)[1]

    try:
        raw_bytes = base64.b64decode(raw_b64, validate=True)
    except Exception:
        raise ValueError("Invalid captured camera image encoding.")

    if len(raw_bytes) > MAX_IMAGE_BYTES:
        raise ValueError("Captured image exceeds maximum 12 MB limit.")
    if len(raw_bytes) < 2000:
        raise ValueError("Captured image is too small or corrupted.")

    try:
        img = Image.open(io.BytesIO(raw_bytes))
        img = ImageOps.exif_transpose(img)
        img.load()
    except Exception:
        raise ValueError("Captured payload is not a valid image.")

    width, height = img.size
    if width < MIN_IMAGE_WIDTH or height < MIN_IMAGE_HEIGHT:
        raise ValueError(
            f"Captured photo resolution ({width}x{height}) is too low. Use live device camera."
        )

    rgb = img.convert("RGB")
    rgb.thumbnail((2048, 2048), Image.Resampling.LANCZOS)

    dhash = compute_dhash(rgb)

    out_buf = io.BytesIO()
    rgb.save(out_buf, format="JPEG", quality=92, subsampling=0, optimize=True)
    clean_jpeg = out_buf.getvalue()
    sha256 = hashlib.sha256(clean_jpeg).hexdigest()

    return VerifiedImageBundle(
        jpeg_bytes=clean_jpeg,
        sha256=sha256,
        dhash=dhash,
        width=rgb.size[0],
        height=rgb.size[1],
    )
