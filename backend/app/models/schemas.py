"""Type-safe Pydantic v2 data models for RescueLens AI."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator

ObjectClass = Literal["person", "vehicle", "building", "flood_zone", "road_blockage"]
VerificationStatus = Literal["unverified", "verified", "rejected", "needs_review"]
SeverityLevel = Literal["critical", "high", "warning", "safe"]
DataSource = Literal["uav_video", "uav_image", "satellite_before", "satellite_after"]


class Coordinate(BaseModel):
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)


class PriorityBreakdown(BaseModel):
    people_impact: int = Field(..., ge=0, le=40)
    flood_damage_severity: int = Field(..., ge=0, le=25)
    accessibility_risk: int = Field(..., ge=0, le=15)
    confidence_factor: int = Field(..., ge=0, le=10)
    facility_distance_risk: int = Field(..., ge=0, le=10)
    total_score: int = Field(..., ge=0, le=100)
    severity_level: SeverityLevel
    formula_summary: str


class Detection(BaseModel):
    id: str = Field(..., min_length=1, max_length=64)
    object_class: ObjectClass
    confidence: float = Field(..., ge=0.0, le=1.0)
    bounding_box: list[int] = Field(..., min_length=4, max_length=4)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    timestamp: str
    priority_score: int = Field(..., ge=0, le=100)
    verification_status: VerificationStatus = "unverified"
    source: DataSource = "uav_video"
    # Explainable & privacy metadata
    frame_index: int = Field(default=0, ge=0)
    zone_label: str = "Zone A"
    affected_people_count: int = Field(default=0, ge=0)
    flood_severity_score: float = Field(default=0.5, ge=0.0, le=1.0)
    blocked_road_nearby: bool = False
    nearest_facility_km: float = Field(default=1.0, ge=0.0)
    nearest_hospital_name: str = ""
    nearest_shelter_name: str = ""
    inference_mode: Literal["yolo_model", "demo_inference"] = "demo_inference"
    privacy_sensitive: bool = False
    notes: str = ""
    priority_breakdown: PriorityBreakdown | None = None

    @field_validator("bounding_box")
    @classmethod
    def validate_bbox(cls, value: list[int]) -> list[int]:
        x1, y1, x2, y2 = value
        if x1 < 0 or y1 < 0 or x2 <= x1 or y2 <= y1:
            raise ValueError("bounding_box must be [x1, y1, x2, y2] with non-negative coords and x2>x1, y2>y1")
        return value


class Facility(BaseModel):
    id: str
    name: str
    kind: Literal["hospital", "shelter", "staging_hub"]
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    capacity_available: int = Field(..., ge=0)
    status: Literal["operational", "limited", "full"] = "operational"


class RoadSegment(BaseModel):
    id: str
    name: str
    status: Literal["blocked", "passable_boat_only", "open_rescue_route"]
    coordinates: list[Coordinate]
    reason: str


class FloodZonePolygon(BaseModel):
    id: str
    name: str
    severity: Literal["critical", "high", "warning"]
    area_sq_km: float = Field(..., gt=0)
    coordinates: list[Coordinate]


class SampledFrame(BaseModel):
    frame_index: int
    timestamp: str
    caption: str
    detection_ids: list[str]
    image_width: int = 800
    image_height: int = 450


class BeforeAfterRegion(BaseModel):
    id: str
    label: str
    damage_type: Literal["new_inundation", "structural_roof_damage", "road_submersion"]
    confidence: float = Field(..., ge=0.0, le=1.0)
    bbox_percent: list[float] = Field(..., min_length=4, max_length=4)
    area_hectares: float = Field(..., ge=0.0)


class BeforeAfterComparison(BaseModel):
    mission_id: str
    before_timestamp: str
    after_timestamp: str
    changed_area_sq_km: float
    damaged_buildings_estimate: int
    impacted_road_segments: int
    disclaimer: str
    regions: list[BeforeAfterRegion]


class PriorityAction(BaseModel):
    priority: int = Field(..., ge=1, le=20)
    action: str = Field(..., min_length=3, max_length=240)
    location: Coordinate
    reason: str = Field(..., min_length=5, max_length=500)
    evidence_ids: list[str] = Field(..., min_length=1)


class GeminiRescuePlan(BaseModel):
    risk_level: Literal["critical", "high", "warning", "safe"]
    priority_actions: list[PriorityAction]
    resources_needed: list[str]
    recommended_route: str
    human_review_notice: str
    plan_source: Literal["gemini_api", "mock_demo"] = "mock_demo"
    model_name: str = "demo-deterministic-planner"
    generated_at: str = ""
    grounded_detection_count: int = 0
    approved_by_operator: bool = False
    approved_at: str | None = None


class AgentTraceStep(BaseModel):
    agent_name: Literal["Vision Agent", "Geo Agent", "Risk Agent", "Gemini Response Agent"]
    status: Literal["completed", "fallback_demo", "skipped"]
    duration_ms: int
    summary: str
    details: list[str]


class ProcessingStrategy(BaseModel):
    frame_sample_stride: int
    total_video_frames: int
    sampled_frames_analyzed: int
    gemini_calls_per_mission: int
    cache_hit: bool
    cache_key: str
    explanation: str


class TelemetryMetadata(BaseModel):
    latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    longitude: float | None = Field(default=None, ge=-180.0, le=180.0)
    altitude_m: float = Field(default=120.0, gt=0.0, le=5000.0)
    yaw_deg: float = Field(default=0.0, ge=-360.0, le=360.0)
    pitch_deg: float = Field(default=-45.0, ge=-90.0, le=0.0)
    fov_deg: float = Field(default=72.0, ge=20.0, le=140.0)
    image_width: int = Field(default=800, ge=100, le=8192)
    image_height: int = Field(default=450, ge=100, le=8192)
    timestamp: str | None = None


class MissionSummary(BaseModel):
    people_detected: int
    vehicles_detected: int
    damaged_buildings: int
    flooded_area_sq_km: float
    critical_alerts: int
    mean_positional_error_m: float
    positional_error_disclaimer: str


class Mission(BaseModel):
    id: str
    name: str
    region: str
    created_at: str
    inference_mode: Literal["yolo_model", "demo_inference"] = "demo_inference"
    center: Coordinate
    summary: MissionSummary
    detections: list[Detection]
    facilities: list[Facility]
    roads: list[RoadSegment]
    flood_zones: list[FloodZonePolygon]
    sampled_frames: list[SampledFrame]
    comparison: BeforeAfterComparison
    rescue_plan: GeminiRescuePlan
    agent_trace: list[AgentTraceStep]
    processing_strategy: ProcessingStrategy


class VerificationUpdateRequest(BaseModel):
    verification_status: VerificationStatus
    reviewer_note: str = Field(default="", max_length=240)


class ResourceAllocationRequest(BaseModel):
    mission_id: str = "mission_demo_delta_01"
    rescue_boats: int = Field(..., ge=0, le=100)
    ambulances: int = Field(..., ge=0, le=100)
    medical_teams: int = Field(..., ge=0, le=100)
    responders: int = Field(..., ge=0, le=500)
    operator_approved: bool = False


class ZoneAllocation(BaseModel):
    zone_label: str
    priority_score: int
    severity_level: SeverityLevel
    assigned_boats: int
    assigned_ambulances: int
    assigned_medical_teams: int
    assigned_responders: int
    evidence_ids: list[str]
    target_coordinate: Coordinate
    rationale: str


class ResourceAllocationResponse(BaseModel):
    mission_id: str
    human_approval_required: bool = True
    plan_finalized: bool = False
    status_label: str
    allocations: list[ZoneAllocation]
    unassigned_resources: dict[str, int]
    notice: str


class PublicConfigResponse(BaseModel):
    app_name: str
    demo_mode: bool
    gemini_configured: bool
    google_maps_configured: bool
    storage_provider: str
    max_upload_mb: int
    frame_sample_stride: int
    inference_mode: Literal["yolo_model", "demo_inference"]
