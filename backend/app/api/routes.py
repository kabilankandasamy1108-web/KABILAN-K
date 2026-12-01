"""FastAPI REST endpoints for RescueLens AI."""

from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import HTMLResponse, JSONResponse, Response

from app.config import get_settings
from app.models.schemas import (
    BeforeAfterComparison,
    GeminiRescuePlan,
    Mission,
    PublicConfigResponse,
    ResourceAllocationRequest,
    ResourceAllocationResponse,
    TelemetryMetadata,
    VerificationUpdateRequest,
)
from app.services.agent_pipeline import AgentPipeline
from app.services.gemini_service import GeminiService
from app.services.georeference_service import GeoreferenceService
from app.services.report_service import build_csv, build_geojson, build_printable_html_report
from app.services.risk_service import RiskService
from app.services.storage_service import LocalJsonStorageBackend
from app.services.upload_service import (
    UploadValidationError,
    as_http_400,
    parse_telemetry_csv,
    validate_media_upload,
)
from app.services.vision_service import VisionService

router = APIRouter(prefix="/api", tags=["rescuelens"])

_settings = get_settings()
_storage = LocalJsonStorageBackend()
_vision = VisionService(frame_sample_stride=_settings.frame_sample_stride)
_geo = GeoreferenceService()
_risk = RiskService()
_gemini = GeminiService(settings=_settings)
_pipeline = AgentPipeline(
    settings=_settings,
    storage=_storage,
    vision=_vision,
    geo=_geo,
    risk=_risk,
    gemini=_gemini,
)


def _sanitize_text(raw: str, max_len: int = 120) -> str:
    cleaned = re.sub(r"[<>]", "", raw.strip())
    return cleaned[:max_len] or "Uploaded UAV Mission"


def _get_or_init_mission(mission_id: str) -> Mission:
    if mission_id == "mission_demo_delta_01":
        return _pipeline.build_demo_mission()
    mission = _storage.get_mission(mission_id)
    if mission is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Requested mission was not found.",
        )
    return mission


@router.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "RescueLens AI"}


@router.get("/config/public", response_model=PublicConfigResponse)
def get_public_config() -> PublicConfigResponse:
    """Expose non-secret configuration status to the frontend."""
    return PublicConfigResponse(
        app_name=_settings.app_name,
        demo_mode=_settings.demo_mode,
        gemini_configured=_settings.gemini_enabled,
        google_maps_configured=_settings.google_maps_configured,
        storage_provider=_settings.storage_provider,
        max_upload_mb=_settings.max_upload_mb,
        frame_sample_stride=_settings.frame_sample_stride,
        inference_mode="demo_inference",
    )


@router.get("/missions/demo", response_model=Mission)
def get_demo_mission() -> Mission:
    """Load or return the preloaded flood disaster demo mission."""
    return _pipeline.build_demo_mission()


@router.get("/missions/{mission_id}", response_model=Mission)
def get_mission(mission_id: str) -> Mission:
    return _get_or_init_mission(mission_id)


@router.post("/missions/upload")
async def upload_mission_media(
    mission_name: str = Form(default="Uploaded UAV Flood Survey"),
    media_file: UploadFile = File(...),
    before_image: UploadFile | None = File(default=None),
    telemetry_csv: UploadFile | None = File(default=None),
) -> dict:
    """Validate and process uploaded UAV video/image, optional before-image, and telemetry CSV."""
    try:
        media_bytes = await media_file.read()
        safe_media_name, media_kind = validate_media_upload(
            filename=media_file.filename,
            content_type=media_file.content_type,
            size_bytes=len(media_bytes),
            max_bytes=_settings.max_upload_bytes,
        )

        before_present = False
        if before_image is not None and before_image.filename:
            before_bytes = await before_image.read()
            validate_media_upload(
                filename=before_image.filename,
                content_type=before_image.content_type,
                size_bytes=len(before_bytes),
                max_bytes=_settings.max_upload_bytes,
                require_image_only=True,
            )
            before_present = True

        telemetry = TelemetryMetadata()
        warnings: list[str] = []
        if telemetry_csv is not None and telemetry_csv.filename:
            csv_bytes = await telemetry_csv.read()
            telemetry, warnings = parse_telemetry_csv(
                filename=telemetry_csv.filename,
                content_type=telemetry_csv.content_type,
                csv_bytes=csv_bytes,
            )
        else:
            warnings.append(
                "No telemetry CSV uploaded; using fallback sector coordinates requiring operator review."
            )
    except UploadValidationError as exc:
        raise as_http_400(exc) from exc

    mission = _pipeline.process_uploaded_mission(
        mission_name=_sanitize_text(mission_name),
        filename=safe_media_name,
        file_bytes=media_bytes,
        media_kind=media_kind,
        telemetry=telemetry,
        before_image_present=before_present,
    )
    return {"mission": mission, "warnings": warnings}


@router.patch("/missions/{mission_id}/detections/{detection_id}/verify", response_model=Mission)
def verify_detection(
    mission_id: str,
    detection_id: str,
    payload: VerificationUpdateRequest,
) -> Mission:
    """Update human verification status (verified, rejected, needs_review, unverified)."""
    mission = _get_or_init_mission(mission_id)
    found = False
    updated_detections = []
    safe_note = _sanitize_text(payload.reviewer_note, max_len=240) if payload.reviewer_note else ""

    for det in mission.detections:
        if det.id == detection_id:
            found = True
            notes = f"{det.notes} [Operator: {safe_note}]".strip() if safe_note else det.notes
            updated_detections.append(
                det.model_copy(
                    update={
                        "verification_status": payload.verification_status,
                        "notes": notes,
                    }
                )
            )
        else:
            updated_detections.append(det)

    if not found:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Detection ID not found in mission.",
        )

    updated_mission = mission.model_copy(update={"detections": updated_detections})
    return _pipeline.recompute_summary(updated_mission)


@router.post("/missions/{mission_id}/agents/plan", response_model=GeminiRescuePlan)
def regenerate_gemini_plan(mission_id: str, approve_plan: bool = Query(default=False)) -> GeminiRescuePlan:
    """Run Gemini Response Agent over verified/active mission facts or record operator approval."""
    mission = _get_or_init_mission(mission_id)
    plan = _gemini.generate_rescue_plan(mission.detections, mission.facilities, mission.roads)
    if approve_plan:
        plan = plan.model_copy(
            update={
                "approved_by_operator": True,
                "approved_at": datetime.now(timezone.utc).isoformat(),
            }
        )
    updated_mission = mission.model_copy(update={"rescue_plan": plan})
    _storage.save_mission(updated_mission)
    return plan


@router.post("/resources/allocate", response_model=ResourceAllocationResponse)
def allocate_rescue_resources(payload: ResourceAllocationRequest) -> ResourceAllocationResponse:
    """Allocate rescue boats, ambulances, medical teams, and responders with evidence."""
    mission = _get_or_init_mission(payload.mission_id)
    return _risk.allocate_resources(mission.detections, payload)


@router.get("/comparison/{mission_id}", response_model=BeforeAfterComparison)
def get_before_after_comparison(mission_id: str) -> BeforeAfterComparison:
    mission = _get_or_init_mission(mission_id)
    return mission.comparison


@router.get("/export/{mission_id}/geojson")
def export_geojson(mission_id: str, public_view: bool = Query(default=False)) -> Response:
    mission = _get_or_init_mission(mission_id)
    data = build_geojson(mission, public_view=public_view)
    return JSONResponse(
        content=data,
        headers={
            "Content-Disposition": f'attachment; filename="{mission.id}_detections.geojson"'
        },
    )


@router.get("/export/{mission_id}/csv")
def export_csv(mission_id: str, public_view: bool = Query(default=False)) -> Response:
    mission = _get_or_init_mission(mission_id)
    csv_text = build_csv(mission, public_view=public_view)
    return Response(
        content=csv_text,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{mission.id}_detections.csv"'
        },
    )


@router.get("/export/{mission_id}/report")
def export_incident_report(mission_id: str, public_view: bool = Query(default=False)) -> HTMLResponse:
    mission = _get_or_init_mission(mission_id)
    html_body = build_printable_html_report(mission, public_view=public_view)
    return HTMLResponse(
        content=html_body,
        headers={
            "Content-Disposition": f'inline; filename="{mission.id}_incident_report.html"'
        },
    )


@router.get("/evaluation/status")
def get_evaluation_status() -> dict:
    """Return sanitized runtime test/security/efficiency metadata without exposing paths or secrets."""
    summary_path = Path(__file__).resolve().parents[1] / "data" / "test_summary.json"
    test_summary = {
        "backend_passed": 0,
        "backend_total": 0,
        "frontend_passed": 0,
        "frontend_total": 0,
        "total_passed": 0,
        "total_tests": 0,
        "status": "unavailable",
        "source_label": "Demo test evidence",
    }
    if summary_path.is_file():
        try:
            loaded = json.loads(summary_path.read_text(encoding="utf-8"))
            test_summary = {
                "backend_passed": int(loaded.get("backend_passed", 0)),
                "backend_total": int(loaded.get("backend_total", 0)),
                "frontend_passed": int(loaded.get("frontend_passed", 0)),
                "frontend_total": int(loaded.get("frontend_total", 0)),
                "total_passed": int(loaded.get("total_passed", 0)),
                "total_tests": int(loaded.get("total_tests", 0)),
                "status": "passed" if loaded.get("status") == "passed" else "unavailable",
                "source_label": str(loaded.get("source_label", "Verified test output")),
            }
        except Exception:
            pass

    return {
        "inference_mode": "demo_inference",
        "gemini_enabled": _settings.gemini_enabled,
        "google_maps_configured": _settings.google_maps_configured,
        "frame_sample_stride": _settings.frame_sample_stride,
        "cors_restricted": True,
        "max_upload_mb": _settings.max_upload_mb,
        "storage_provider": _settings.storage_provider,
        "test_summary": test_summary,
    }
