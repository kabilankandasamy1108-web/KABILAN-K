"""Tests for strict upload validation and CSV telemetry parsing."""

import pytest

from app.services.upload_service import (
    UploadValidationError,
    parse_telemetry_csv,
    validate_media_upload,
)


def test_rejects_unsupported_extension_and_mime() -> None:
    with pytest.raises(UploadValidationError, match="Unsupported file extension"):
        validate_media_upload(
            filename="payload.exe",
            content_type="application/octet-stream",
            size_bytes=1024,
            max_bytes=50 * 1024 * 1024,
        )

    with pytest.raises(UploadValidationError, match="Unsupported MIME type"):
        validate_media_upload(
            filename="frame.jpg",
            content_type="application/x-msdownload",
            size_bytes=1024,
            max_bytes=50 * 1024 * 1024,
        )


def test_rejects_path_traversal_and_oversized_upload() -> None:
    with pytest.raises(UploadValidationError, match="path characters"):
        validate_media_upload(
            filename="../../etc/passwd.jpg",
            content_type="image/jpeg",
            size_bytes=500,
            max_bytes=50 * 1024 * 1024,
        )

    with pytest.raises(UploadValidationError, match="exceeds maximum"):
        validate_media_upload(
            filename="uav_sweep.mp4",
            content_type="video/mp4",
            size_bytes=60 * 1024 * 1024,
            max_bytes=50 * 1024 * 1024,
        )


def test_accepts_valid_media_and_handles_missing_csv_gps_safely() -> None:
    safe_name, kind = validate_media_upload(
        filename="delta_flight_01.mp4",
        content_type="video/mp4",
        size_bytes=2048,
        max_bytes=50 * 1024 * 1024,
    )
    assert safe_name == "delta_flight_01.mp4"
    assert kind == "uav_video"

    csv_missing_gps = b"altitude_m,yaw_deg,timestamp\n110,45,2026-12-01T10:32:00Z\n"
    meta, warnings = parse_telemetry_csv("flight.csv", "text/csv", csv_missing_gps)
    assert meta.latitude is None
    assert meta.altitude_m == 110.0
    assert any("Missing GPS" in w for w in warnings)
