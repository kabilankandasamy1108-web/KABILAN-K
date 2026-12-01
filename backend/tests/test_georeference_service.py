"""Tests for GeoreferenceService GPS validation and bounding-box projection."""

import pytest

from app.models.schemas import TelemetryMetadata
from app.services.georeference_service import GeoreferenceService


def test_georeference_projects_valid_gps_metadata() -> None:
    geo = GeoreferenceService()
    meta = TelemetryMetadata(
        latitude=12.9716,
        longitude=77.5946,
        altitude_m=120.0,
        yaw_deg=0.0,
        pitch_deg=-45.0,
        fov_deg=72.0,
        image_width=800,
        image_height=450,
    )
    valid, warning = geo.validate_telemetry(meta)
    assert valid is True
    assert warning is None

    # Center bounding box should project close to drone nadir/center
    center_res = geo.project_bounding_box(meta, [360, 195, 440, 255])
    assert abs(center_res.latitude - 12.9716) < 0.001
    assert abs(center_res.longitude - 77.5946) < 0.001

    # Top-right bounding box should shift north-east when yaw=0
    ne_res = geo.project_bounding_box(meta, [640, 40, 740, 110])
    assert ne_res.latitude > center_res.latitude
    assert ne_res.longitude > center_res.longitude


def test_georeference_flags_missing_gps_metadata() -> None:
    geo = GeoreferenceService()
    missing_meta = TelemetryMetadata(latitude=None, longitude=None)
    valid, warning = geo.validate_telemetry(missing_meta)
    assert valid is False
    assert warning is not None and "Missing UAV GPS" in warning

    with pytest.raises(ValueError):
        geo.project_bounding_box(missing_meta, [100, 100, 200, 200])
