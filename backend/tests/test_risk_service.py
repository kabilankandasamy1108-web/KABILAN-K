"""Tests for RiskService priority scoring and resource allocation."""

from app.models.schemas import Detection, ResourceAllocationRequest
from app.services.risk_service import RiskService


def test_stranded_people_rank_above_damaged_buildings() -> None:
    risk = RiskService()
    stranded_person = Detection(
        id="det_person",
        object_class="person",
        confidence=0.85,
        bounding_box=[100, 100, 180, 240],
        latitude=12.9716,
        longitude=77.5946,
        timestamp="2026-12-01T10:32:00Z",
        priority_score=0,
        verification_status="unverified",
        source="uav_video",
        affected_people_count=3,
        flood_severity_score=0.85,
        blocked_road_nearby=True,
        nearest_facility_km=1.0,
    )
    damaged_building = Detection(
        id="det_building",
        object_class="building",
        confidence=0.95,
        bounding_box=[200, 80, 420, 260],
        latitude=12.9720,
        longitude=77.5950,
        timestamp="2026-12-01T10:32:00Z",
        priority_score=0,
        verification_status="verified",
        source="uav_image",
        affected_people_count=0,
        flood_severity_score=0.90,
        blocked_road_nearby=True,
        nearest_facility_km=1.0,
    )

    sorted_dets = risk.score_and_sort_detections([damaged_building, stranded_person])
    assert sorted_dets[0].id == "det_person"
    assert sorted_dets[0].priority_score > sorted_dets[1].priority_score
    assert sorted_dets[0].priority_breakdown is not None
    assert sorted_dets[0].priority_breakdown.people_impact > 0
    assert sorted_dets[1].priority_breakdown is not None
    assert sorted_dets[1].priority_breakdown.people_impact == 0


def test_resource_allocator_requires_human_approval_and_cites_evidence() -> None:
    risk = RiskService()
    det = Detection(
        id="det_001",
        object_class="person",
        confidence=0.92,
        bounding_box=[10, 10, 80, 120],
        latitude=12.9716,
        longitude=77.5946,
        timestamp="2026-12-01T10:32:00Z",
        priority_score=92,
        zone_label="Zone A",
        affected_people_count=4,
        flood_severity_score=0.9,
        blocked_road_nearby=True,
    )
    scored = risk.score_and_sort_detections([det])
    req = ResourceAllocationRequest(
        mission_id="mission_demo_delta_01",
        rescue_boats=2,
        ambulances=1,
        medical_teams=2,
        responders=6,
        operator_approved=False,
    )
    res = risk.allocate_resources(scored, req)
    assert res.human_approval_required is True
    assert res.plan_finalized is False
    assert len(res.allocations) == 1
    assert "det_001" in res.allocations[0].evidence_ids
    assert res.allocations[0].assigned_boats >= 1
