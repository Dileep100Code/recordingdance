from collections import defaultdict
import time
from fastapi import HTTPException, Request, status


class SlidingWindowRateLimiter:
    """In-memory per-IP sliding window rate limiter for uploads."""

    def __init__(self):
        self._buckets: dict[str, list[float]] = defaultdict(list)

    def check(self, key: str, max_requests: int, window_seconds: int) -> None:
        now = time.monotonic()
        cutoff = now - window_seconds
        timestamps = [t for t in self._buckets[key] if t > cutoff]
        if len(timestamps) >= max_requests:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many uploads from this device. Please wait a few minutes.",
            )
        timestamps.append(now)
        self._buckets[key] = timestamps


rate_limiter = SlidingWindowRateLimiter()


def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"
