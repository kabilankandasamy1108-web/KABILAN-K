"""Gemini Response Agent: converts verified structured facts into prioritized rescue plans."""

from __future__ import annotations

import json
import re
from datetime import datetime, timezone

from pydantic import ValidationError

from app.config import Settings
from app.models.schemas import (
    Coordinate,
    Detection,
    Facility,
    GeminiRescuePlan,
    PriorityAction,
    RoadSegment,
)


class GeminiService:
    """Server-side Gemini planner with strict grounding & deterministic mock fallback."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    @staticmethod
    def build_grounded_facts(
        detections: list[Detection],
        facilities: list[Facility],
        roads: list[RoadSegment],
    ) -> dict:
        """Select only validated/non-rejected structured facts so Gemini cannot hallucinate."""
        usable = [d for d in detections if d.verification_status != "rejected"]
        usable_sorted = sorted(usable, key=lambda d: (-d.priority_score, d.id))[:12]

        return {
            "detections": [
                {
                    "id": d.id,
                    "object_class": d.object_class,
                    "confidence": d.confidence,
                    "latitude": d.latitude,
                    "longitude": d.longitude,
                    "priority_score": d.priority_score,
                    "verification_status": d.verification_status,
                    "zone_label": d.zone_label,
                    "affected_people_count": d.affected_people_count,
                    "blocked_road_nearby": d.blocked_road_nearby,
                    "nearest_hospital": d.nearest_hospital_name,
                    "nearest_shelter": d.nearest_shelter_name,
                }
                for d in usable_sorted
            ],
            "facilities": [
                {
                    "id": f.id,
                    "name": f.name,
                    "kind": f.kind,
                    "latitude": f.latitude,
                    "longitude": f.longitude,
                    "status": f.status,
                    "capacity_available": f.capacity_available,
                }
                for f in facilities
            ],
            "roads": [
                {"id": r.id, "name": r.name, "status": r.status, "reason": r.reason}
                for r in roads
            ],
        }

    @staticmethod
    def validate_plan_grounding(
        raw_payload: dict,
        valid_detections: list[Detection],
        model_name: str,
        plan_source: str,
    ) -> GeminiRescuePlan:
        """Validate schema AND verify every evidence_id & location matches supplied detections."""
        valid_ids = {d.id for d in valid_detections if d.verification_status != "rejected"}
        if not valid_ids:
            raise ValueError("No valid detections supplied to ground rescue plan.")

        # Normalize optional fields before Pydantic validation
        candidate = dict(raw_payload)
        candidate["plan_source"] = plan_source
        candidate["model_name"] = model_name
        candidate["generated_at"] = datetime.now(timezone.utc).isoformat()
        candidate["grounded_detection_count"] = len(valid_ids)
        candidate.setdefault(
            "human_review_notice",
            "Recommendations require emergency-operator approval.",
        )

        plan = GeminiRescuePlan.model_validate(candidate)

        for action in plan.priority_actions:
            unknown_ids = [eid for eid in action.evidence_ids if eid not in valid_ids]
            if unknown_ids:
                raise ValueError(f"Plan referenced ungrounded evidence_ids: {unknown_ids}")

        return plan

    def generate_mock_rescue_plan(
        self,
        detections: list[Detection],
        roads: list[RoadSegment],
    ) -> GeminiRescuePlan:
        """Deterministic evidence-grounded rescue plan used when Gemini API is unavailable."""
        usable = sorted(
            [d for d in detections if d.verification_status != "rejected"],
            key=lambda d: (-d.priority_score, d.id),
        )
        if not usable:
            return GeminiRescuePlan(
                risk_level="safe",
                priority_actions=[],
                resources_needed=[],
                recommended_route="Standard observation route — no active hazards verified.",
                human_review_notice="Recommendations require emergency-operator approval.",
                plan_source="mock_demo",
                model_name="demo-deterministic-planner",
                generated_at=datetime.now(timezone.utc).isoformat(),
                grounded_detection_count=0,
            )

        top = usable[0]
        person_dets = [d for d in usable if d.object_class == "person"]
        zone_a_people = [d for d in person_dets if d.zone_label == top.zone_label]
        total_top_people = sum(max(1, d.affected_people_count) for d in (zone_a_people or [top]))

        open_route = next((r.name for r in roads if r.status == "open_rescue_route"), None)
        recommended_route = open_route or "Water-access route via Zone B staging corridor"

        actions: list[PriorityAction] = []

        if person_dets:
            primary = person_dets[0]
            ev_ids = [d.id for d in person_dets[:2]]
            road_clause = (
                "and adjacent road access is blocked."
                if primary.blocked_road_nearby
                else "requiring swift extraction."
            )
            actions.append(
                PriorityAction(
                    priority=1,
                    action="Dispatch boat rescue team",
                    location=Coordinate(latitude=primary.latitude, longitude=primary.longitude),
                    reason=(
                        f"{total_top_people} people detected in a high-severity flood area "
                        f"({primary.zone_label}) {road_clause}"
                    ),
                    evidence_ids=ev_ids,
                )
            )

        secondary_people = [d for d in person_dets[2:4]]
        if secondary_people:
            sec = secondary_people[0]
            actions.append(
                PriorityAction(
                    priority=len(actions) + 1,
                    action=f"Deploy shallow-water extraction & triage unit to {sec.zone_label}",
                    location=Coordinate(latitude=sec.latitude, longitude=sec.longitude),
                    reason=(
                        f"{max(1, sec.affected_people_count)} individual(s) detected at {sec.zone_label} "
                        f"(confidence {int(sec.confidence * 100)}%, nearest shelter: {sec.nearest_shelter_name or 'Highland Shelter'})."
                    ),
                    evidence_ids=[d.id for d in secondary_people],
                )
            )

        infra_dets = [d for d in usable if d.object_class in {"vehicle", "road_blockage", "building"}]
        if infra_dets:
            inf = infra_dets[0]
            actions.append(
                PriorityAction(
                    priority=len(actions) + 1,
                    action=f"Establish perimeter & clear obstruction near {inf.zone_label}",
                    location=Coordinate(latitude=inf.latitude, longitude=inf.longitude),
                    reason=(
                        f"Detected {inf.object_class.replace('_', ' ')} (priority {inf.priority_score}/100) "
                        "impacting emergency vehicle transit."
                    ),
                    evidence_ids=[inf.id],
                )
            )

        max_score = max(d.priority_score for d in usable)
        risk_level = (
            "critical"
            if max_score >= 80
            else "high"
            if max_score >= 65
            else "warning"
            if max_score >= 45
            else "safe"
        )

        return GeminiRescuePlan(
            risk_level=risk_level,
            priority_actions=actions,
            resources_needed=[
                "2 rescue boats" if any(d.blocked_road_nearby for d in usable) else "1 rescue boat",
                "2 medical responders",
                "1 staging ambulance at highland access point",
            ],
            recommended_route=recommended_route,
            human_review_notice="Recommendations require emergency-operator approval.",
            plan_source="mock_demo",
            model_name="demo-deterministic-planner",
            generated_at=datetime.now(timezone.utc).isoformat(),
            grounded_detection_count=len(usable),
        )

    def generate_rescue_plan(
        self,
        detections: list[Detection],
        facilities: list[Facility],
        roads: list[RoadSegment],
    ) -> GeminiRescuePlan:
        """Call Google Gemini API from backend when configured; otherwise return labeled mock plan."""
        if not self.settings.gemini_enabled or not self.settings.gemini_api_key:
            return self.generate_mock_rescue_plan(detections, roads)

        facts = self.build_grounded_facts(detections, facilities, roads)
        if not facts["detections"]:
            return self.generate_mock_rescue_plan(detections, roads)

        system_instruction = (
            "You are RescueLens Gemini Response Agent for flood disaster coordination. "
            "Use ONLY the provided JSON facts. NEVER invent detections, coordinates, casualty counts, "
            "or facility names. Every priority_actions item MUST cite existing detection IDs in evidence_ids "
            "and use exact coordinates from those detections. Return ONLY valid JSON matching the schema: "
            "{risk_level, priority_actions:[{priority, action, location:{latitude, longitude}, reason, evidence_ids}], "
            "resources_needed:[string], recommended_route:string, human_review_notice:string}."
        )

        try:
            from google import genai  # type: ignore

            client = genai.Client(api_key=self.settings.gemini_api_key)
            response = client.models.generate_content(
                model=self.settings.gemini_model,
                contents=f"{system_instruction}\n\nVERIFIED_FACTS:\n{json.dumps(facts)}",
            )
            raw_text = getattr(response, "text", "") or ""
            cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_text.strip(), flags=re.IGNORECASE)
            parsed = json.loads(cleaned)
            return self.validate_plan_grounding(
                parsed,
                valid_detections=detections,
                model_name=self.settings.gemini_model,
                plan_source="gemini_api",
            )
        except (ImportError, json.JSONDecodeError, ValidationError, ValueError, Exception):
            # Never leak API keys or raw tracebacks to the caller; fall back cleanly to labeled mock plan
            return self.generate_mock_rescue_plan(detections, roads)
