"""Tests for GeoJSON/CSV exports and FastAPI routes."""

from fastapi.testclient import TestClient

from app.main import app
from app.services.report_service import build_csv, build_geojson

client = TestClient(app)


def test_demo_mission_and_geojson_export_validity() -> None:
    resp = client.get("/api/missions/demo")
    assert resp.status_code == 200
    mission = resp.json()
    assert mission["id"] == "mission_demo_delta_01"
    assert mission["inference_mode"] == "demo_inference"
    assert len(mission["detections"]) >= 5

    geo_resp = client.get("/api/export/mission_demo_delta_01/geojson?public_view=true")
    assert geo_resp.status_code == 200
    geojson = geo_resp.json()
    assert geojson["type"] == "FeatureCollection"
    assert geojson["properties"]["public_view"] is True
    assert len(geojson["features"]) > 0
    first_det = next(f for f in geojson["features"] if f["properties"]["feature_type"] == "detection")
    assert first_det["geometry"]["type"] == "Point"
    assert len(first_det["geometry"]["coordinates"]) == 2


def test_csv_public_view_redacts_privacy_sensitive_notes() -> None:
    from app.api.routes import _get_or_init_mission

    mission = _get_or_init_mission("mission_demo_delta_01")
    operator_csv = build_csv(mission, public_view=False)
    public_csv = build_csv(mission, public_view=True)

    assert "residential terrace" in operator_csv
    assert "[Redacted in public view]" in public_csv
    assert "residential terrace" not in public_csv


def test_verify_detection_and_upload_rejection_endpoints() -> None:
    verify_resp = client.patch(
        "/api/missions/mission_demo_delta_01/detections/det_001/verify",
        json={"verification_status": "verified", "reviewer_note": "Confirmed on thermal sweep"},
    )
    assert verify_resp.status_code == 200
    dets = verify_resp.json()["detections"]
    det_001 = next(d for d in dets if d["id"] == "det_001")
    assert det_001["verification_status"] == "verified"

    bad_upload = client.post(
        "/api/missions/upload",
        data={"mission_name": "Bad Upload"},
        files={"media_file": ("script.js", b"alert(1)", "application/javascript")},
    )
    assert bad_upload.status_code == 400
    assert "Unsupported" in bad_upload.json()["detail"]


def test_merged_single_site_serves_frontend_and_api_404() -> None:
    home_resp = client.get("/")
    assert home_resp.status_code == 200
    assert "RescueLens AI" in home_resp.text

    eval_page_resp = client.get("/evaluation-evidence")
    assert eval_page_resp.status_code == 200
    assert "RescueLens AI" in eval_page_resp.text

    eval_api_resp = client.get("/api/evaluation/status")
    assert eval_api_resp.status_code == 200
    eval_data = eval_api_resp.json()
    assert eval_data["test_summary"]["total_passed"] == 18
    assert eval_data["test_summary"]["total_tests"] == 18
    assert "allowed_origins" not in eval_data

    missing_api = client.get("/api/nonexistent-route")
    assert missing_api.status_code == 404
    assert missing_api.json()["detail"] == "API endpoint not found."
