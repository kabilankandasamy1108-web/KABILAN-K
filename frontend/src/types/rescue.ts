export type ObjectClass = 'person' | 'vehicle' | 'building' | 'flood_zone' | 'road_blockage';
export type VerificationStatus = 'unverified' | 'verified' | 'rejected' | 'needs_review';
export type SeverityLevel = 'critical' | 'high' | 'warning' | 'safe';
export type DataSource = 'uav_video' | 'uav_image' | 'satellite_before' | 'satellite_after';

export interface Coordinate {
  latitude: number;
  longitude: number;
}

export interface PriorityBreakdown {
  people_impact: number;
  flood_damage_severity: number;
  accessibility_risk: number;
  confidence_factor: number;
  facility_distance_risk: number;
  total_score: number;
  severity_level: SeverityLevel;
  formula_summary: string;
}

export interface Detection {
  id: string;
  object_class: ObjectClass;
  confidence: number;
  bounding_box: [number, number, number, number];
  latitude: number;
  longitude: number;
  timestamp: string;
  priority_score: number;
  verification_status: VerificationStatus;
  source: DataSource;
  frame_index: number;
  zone_label: string;
  affected_people_count: number;
  flood_severity_score: number;
  blocked_road_nearby: boolean;
  nearest_facility_km: number;
  nearest_hospital_name: string;
  nearest_shelter_name: string;
  inference_mode: 'yolo_model' | 'demo_inference';
  privacy_sensitive: boolean;
  notes: string;
  priority_breakdown?: PriorityBreakdown | null;
}

export interface Facility {
  id: string;
  name: string;
  kind: 'hospital' | 'shelter' | 'staging_hub';
  latitude: number;
  longitude: number;
  capacity_available: number;
  status: 'operational' | 'limited' | 'full';
}

export interface RoadSegment {
  id: string;
  name: string;
  status: 'blocked' | 'passable_boat_only' | 'open_rescue_route';
  coordinates: Coordinate[];
  reason: string;
}

export interface FloodZonePolygon {
  id: string;
  name: string;
  severity: 'critical' | 'high' | 'warning';
  area_sq_km: number;
  coordinates: Coordinate[];
}

export interface SampledFrame {
  frame_index: number;
  timestamp: string;
  caption: string;
  detection_ids: string[];
  image_width: number;
  image_height: number;
}

export interface BeforeAfterRegion {
  id: string;
  label: string;
  damage_type: 'new_inundation' | 'structural_roof_damage' | 'road_submersion';
  confidence: number;
  bbox_percent: [number, number, number, number];
  area_hectares: number;
}

export interface BeforeAfterComparison {
  mission_id: string;
  before_timestamp: string;
  after_timestamp: string;
  changed_area_sq_km: number;
  damaged_buildings_estimate: number;
  impacted_road_segments: number;
  disclaimer: string;
  regions: BeforeAfterRegion[];
}

export interface PriorityAction {
  priority: number;
  action: string;
  location: Coordinate;
  reason: string;
  evidence_ids: string[];
}

export interface GeminiRescuePlan {
  risk_level: SeverityLevel;
  priority_actions: PriorityAction[];
  resources_needed: string[];
  recommended_route: string;
  human_review_notice: string;
  plan_source: 'gemini_api' | 'mock_demo';
  model_name: string;
  generated_at: string;
  grounded_detection_count: number;
  approved_by_operator: boolean;
  approved_at?: string | null;
}

export interface AgentTraceStep {
  agent_name: 'Vision Agent' | 'Geo Agent' | 'Risk Agent' | 'Gemini Response Agent';
  status: 'completed' | 'fallback_demo' | 'skipped';
  duration_ms: number;
  summary: string;
  details: string[];
}

export interface ProcessingStrategy {
  frame_sample_stride: number;
  total_video_frames: number;
  sampled_frames_analyzed: number;
  gemini_calls_per_mission: number;
  cache_hit: boolean;
  cache_key: string;
  explanation: string;
}

export interface MissionSummary {
  people_detected: number;
  vehicles_detected: number;
  damaged_buildings: number;
  flooded_area_sq_km: number;
  critical_alerts: number;
  mean_positional_error_m: number;
  positional_error_disclaimer: string;
}

export interface Mission {
  id: string;
  name: string;
  region: string;
  created_at: string;
  inference_mode: 'yolo_model' | 'demo_inference';
  center: Coordinate;
  summary: MissionSummary;
  detections: Detection[];
  facilities: Facility[];
  roads: RoadSegment[];
  flood_zones: FloodZonePolygon[];
  sampled_frames: SampledFrame[];
  comparison: BeforeAfterComparison;
  rescue_plan: GeminiRescuePlan;
  agent_trace: AgentTraceStep[];
  processing_strategy: ProcessingStrategy;
}

export interface ResourceAllocationRequest {
  mission_id: string;
  rescue_boats: number;
  ambulances: number;
  medical_teams: number;
  responders: number;
  operator_approved: boolean;
}

export interface ZoneAllocation {
  zone_label: string;
  priority_score: number;
  severity_level: SeverityLevel;
  assigned_boats: number;
  assigned_ambulances: number;
  assigned_medical_teams: number;
  assigned_responders: number;
  evidence_ids: string[];
  target_coordinate: Coordinate;
  rationale: string;
}

export interface ResourceAllocationResponse {
  mission_id: string;
  human_approval_required: boolean;
  plan_finalized: boolean;
  status_label: string;
  allocations: ZoneAllocation[];
  unassigned_resources: Record<string, number>;
  notice: string;
}

export interface PublicConfig {
  app_name: string;
  demo_mode: boolean;
  gemini_configured: boolean;
  google_maps_configured: boolean;
  storage_provider: string;
  max_upload_mb: number;
  frame_sample_stride: number;
  inference_mode: 'yolo_model' | 'demo_inference';
}

export interface TestSummary {
  backend_passed: number;
  backend_total: number;
  frontend_passed: number;
  frontend_total: number;
  total_passed: number;
  total_tests: number;
  status: 'passed' | 'unavailable';
  source_label: string;
}

export interface EvaluationStatusResponse {
  inference_mode: 'yolo_model' | 'demo_inference';
  gemini_enabled: boolean;
  google_maps_configured: boolean;
  frame_sample_stride: number;
  cors_restricted: boolean;
  max_upload_mb: number;
  storage_provider: string;
  test_summary: TestSummary;
}

export type AppView =
  | 'landing'
  | 'dashboard'
  | 'upload'
  | 'comparison'
  | 'evidence';
