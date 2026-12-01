"""Strict upload validation and telemetry CSV parsing service."""

from __future__ import annotations

import csv
import io
import re
from pathlib import Path

from fastapi import HTTPException, status

from app.models.schemas import TelemetryMetadata

ALLOWED_MEDIA_EXTENSIONS = {".mp4", ".mov", ".webm", ".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_VIDEO_EXTENSIONS = {".mp4", ".mov", ".webm"}
ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_MEDIA_MIME_TYPES = {
    "video/mp4",
    "video/quicktime",
    "video/webm",
    "image/jpeg",
    "image/png",
    "image/webp",
}
ALLOWED_CSV_EXTENSIONS = {".csv"}
ALLOWED_CSV_MIME_TYPES = {"text/csv", "application/vnd.ms-excel", "text/plain"}

SAFE_FILENAME_PATTERN = re.compile(r"^[A-Za-z0-9._-]+$")


class UploadValidationError(ValueError):
    """Raised when an uploaded filename, MIME type, size, or telemetry payload is invalid."""


def sanitize_filename(filename: str | None) -> str:
    """Validate and normalize an uploaded filename to block path traversal."""
    if not filename or not filename.strip():
        raise UploadValidationError("Filename is required.")
    base = Path(filename.strip()).name
    if base != filename.strip() or ".." in filename or "/" in filename or "\\" in filename:
        raise UploadValidationError("Invalid filename path characters detected.")
    if not SAFE_FILENAME_PATTERN.match(base):
        raise UploadValidationError(
            "Filename contains unsupported characters. Use letters, numbers, '.', '-', or '_'."
        )
    return base


def validate_media_upload(
    filename: str | None,
    content_type: str | None,
    size_bytes: int,
    max_bytes: int,
    require_image_only: bool = False,
) -> tuple[str, str]:
    """Validate uploaded UAV video or image file and return (safe_name, media_kind)."""
    safe_name = sanitize_filename(filename)
    ext = Path(safe_name).suffix.lower()

    allowed_exts = ALLOWED_IMAGE_EXTENSIONS if require_image_only else ALLOWED_MEDIA_EXTENSIONS
    if ext not in allowed_exts:
        raise UploadValidationError(
            f"Unsupported file extension '{ext}'. Allowed: {', '.join(sorted(allowed_exts))}."
        )

    normalized_mime = (content_type or "").split(";")[0].strip().lower()
    if normalized_mime and normalized_mime not in ALLOWED_MEDIA_MIME_TYPES:
        raise UploadValidationError(f"Unsupported MIME type '{normalized_mime}'.")

    if size_bytes <= 0:
        raise UploadValidationError("Uploaded file is empty.")
    if size_bytes > max_bytes:
        max_mb = round(max_bytes / (1024 * 1024), 1)
        raise UploadValidationError(f"File exceeds maximum allowed size of {max_mb} MB.")

    media_kind = "uav_video" if ext in ALLOWED_VIDEO_EXTENSIONS else "uav_image"
    return safe_name, media_kind


def parse_telemetry_csv(
    filename: str | None,
    content_type: str | None,
    csv_bytes: bytes,
    max_bytes: int = 2 * 1024 * 1024,
) -> tuple[TelemetryMetadata, list[str]]:
    """Safely parse optional drone telemetry CSV, reporting missing metadata warnings."""
    safe_name = sanitize_filename(filename)
    ext = Path(safe_name).suffix.lower()
    if ext not in ALLOWED_CSV_EXTENSIONS:
        raise UploadValidationError("Telemetry file must be a .csv file.")

    normalized_mime = (content_type or "").split(";")[0].strip().lower()
    if normalized_mime and normalized_mime not in ALLOWED_CSV_MIME_TYPES:
        raise UploadValidationError(f"Unsupported telemetry MIME type '{normalized_mime}'.")

    if len(csv_bytes) > max_bytes:
        raise UploadValidationError("Telemetry CSV exceeds maximum allowed size of 2 MB.")
    if not csv_bytes.strip():
        return TelemetryMetadata(), ["Telemetry CSV is empty; using relative frame coordinates."]

    try:
        decoded = csv_bytes.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise UploadValidationError("Telemetry CSV must be UTF-8 encoded.") from exc

    reader = csv.DictReader(io.StringIO(decoded))
    rows = list(reader)
    if not rows:
        return TelemetryMetadata(), ["Telemetry CSV has headers only; GPS metadata missing."]

    first = {str(k).strip().lower(): (v.strip() if isinstance(v, str) else "") for k, v in rows[0].items() if k}
    warnings: list[str] = []

    def _opt_float(keys: list[str]) -> float | None:
        for k in keys:
            if k in first and first[k] != "":
                try:
                    return float(first[k])
                except ValueError:
                    warnings.append(f"Invalid numeric value for '{k}'; ignored.")
        return None

    lat = _opt_float(["latitude", "lat"])
    lon = _opt_float(["longitude", "lon", "lng"])
    alt = _opt_float(["altitude_m", "altitude", "alt"]) or 120.0
    yaw = _opt_float(["yaw_deg", "yaw", "heading"]) or 0.0
    pitch = _opt_float(["pitch_deg", "pitch"]) or -45.0
    fov = _opt_float(["fov_deg", "fov"]) or 72.0
    ts = first.get("timestamp") or None

    if lat is None or lon is None:
        warnings.append("Missing GPS latitude/longitude in telemetry CSV; georeferencing requires fallback coordinates.")

    try:
        meta = TelemetryMetadata(
            latitude=lat,
            longitude=lon,
            altitude_m=alt,
            yaw_deg=yaw,
            pitch_deg=pitch,
            fov_deg=fov,
            timestamp=ts,
        )
    except Exception as exc:
        raise UploadValidationError(f"Telemetry metadata out of valid range: {exc}") from exc

    return meta, warnings


def as_http_400(exc: UploadValidationError) -> HTTPException:
    return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
