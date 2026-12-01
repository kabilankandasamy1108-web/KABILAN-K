"""Tests for GeminiService structured output validation and mock fallback."""

import pytest

from app.config import Settings
from app.data.demo_mission import get_demo_facilities, get_demo_roads, get_raw_demo_detections
from app.services.gemini_service import GeminiService


def _test_settings() -> Settings:
    return Settings(
        app_name="RescueLens AI",
        demo_mode=True,
        gemini_api_key=None,
        gemini_model="gemini-2.5-flash",
        google_maps_configured=False,
        allowed_origins=["http://localhost:5173"],
        max_upload_mb=50,
        frame_sample_stride=10,
        storage_provider="local_json",
    )


def test_gemini_mock_fallback_returns_valid_grounded_schema() -> None:
    service = GeminiService(_test_settings())
    dets = get_raw_demo_detections()
    facilities = get_demo_facilities()
    roads = get_demo_roads()

    plan = service.generate_rescue_plan(dets, facilities, roads)
    assert plan.plan_source == "mock_demo"
    assert plan.risk_level in {"critical", "high", "warning", "safe"}
    assert len(plan.priority_actions) >= 1
    valid_ids = {d.id for d in dets}
    for action in plan.priority_actions:
        assert all(eid in valid_ids for eid in action.evidence_ids)


def test_gemini_grounding_rejects_invented_evidence_ids() -> None:
    service = GeminiService(_test_settings())
    dets = get_raw_demo_detections()
    hallucinated_payload = {
        "risk_level": "critical",
        "priority_actions": [
            {
                "priority": 1,
                "action": "Dispatch helicopter",
                "location": {"latitude": 12.9716, "longitude": 77.5946},
                "reason": "Invented detection claim.",
                "evidence_ids": ["det_invented_999"],
            }
        ],
        "resources_needed": ["1 boat"],
        "recommended_route": "Zone B",
        "human_review_notice": "Operator approval required.",
    }
    with pytest.raises(ValueError, match="ungrounded evidence_ids"):
        service.validate_plan_grounding(
            hallucinated_payload,
            valid_detections=dets,
            model_name="gemini-2.5-flash",
            plan_source="gemini_api",
        )
