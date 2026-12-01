"""Risk Agent: transparent explainable priority scoring & evidence-backed resource allocation."""

from __future__ import annotations

from collections import defaultdict

from app.models.schemas import (
    Coordinate,
    Detection,
    PriorityBreakdown,
    ResourceAllocationRequest,
    ResourceAllocationResponse,
    SeverityLevel,
    ZoneAllocation,
)


class RiskService:
    """Calculates transparent priority scores and allocates rescue resources."""

    @staticmethod
    def score_detection(det: Detection) -> PriorityBreakdown:
        """
        Explainable formula:
        priority score =
          people impact (0-40) +
          flood/damage severity (0-25) +
          blocked-road/accessibility risk (0-15) +
          confidence (0-10) +
          distance from safe facility (0-10)
        """
        if det.object_class == "person":
            people_count = max(1, det.affected_people_count)
            people_impact = min(40, 26 + people_count * 3)
        elif det.affected_people_count > 0:
            people_impact = min(24, 12 + det.affected_people_count * 4)
        else:
            people_impact = 0

        flood_damage_severity = min(25, max(0, round(det.flood_severity_score * 25)))

        if det.blocked_road_nearby or det.object_class == "road_blockage":
            accessibility_risk = 15
        else:
            accessibility_risk = 4

        confidence_factor = min(10, max(0, round(det.confidence * 10)))
        facility_distance_risk = min(10, max(1, round(det.nearest_facility_km * 4)))

        total = min(
            100,
            people_impact
            + flood_damage_severity
            + accessibility_risk
            + confidence_factor
            + facility_distance_risk,
        )

        if total >= 80:
            severity: SeverityLevel = "critical"
        elif total >= 65:
            severity = "high"
        elif total >= 45:
            severity = "warning"
        else:
            severity = "safe"

        formula_summary = (
            f"People({people_impact}) + Flood/Damage({flood_damage_severity}) + "
            f"AccessRisk({accessibility_risk}) + Confidence({confidence_factor}) + "
            f"FacilityDist({facility_distance_risk}) = {total}/100"
        )

        return PriorityBreakdown(
            people_impact=people_impact,
            flood_damage_severity=flood_damage_severity,
            accessibility_risk=accessibility_risk,
            confidence_factor=confidence_factor,
            facility_distance_risk=facility_distance_risk,
            total_score=total,
            severity_level=severity,
            formula_summary=formula_summary,
        )

    def score_and_sort_detections(self, detections: list[Detection]) -> list[Detection]:
        scored: list[Detection] = []
        for det in detections:
            breakdown = self.score_detection(det)
            scored.append(
                det.model_copy(
                    update={
                        "priority_score": breakdown.total_score,
                        "priority_breakdown": breakdown,
                    }
                )
            )
        scored.sort(key=lambda d: (-d.priority_score, -d.confidence, d.id))
        return scored

    def allocate_resources(
        self,
        detections: list[Detection],
        request: ResourceAllocationRequest,
    ) -> ResourceAllocationResponse:
        """Allocate available boats, ambulances, medical teams, and responders to highest-priority zones."""
        active_detections = [d for d in detections if d.verification_status != "rejected"]
        grouped: dict[str, list[Detection]] = defaultdict(list)
        for det in active_detections:
            grouped[det.zone_label].append(det)

        # Rank zones by max priority score then stranded people count
        ranked_zones = sorted(
            grouped.items(),
            key=lambda item: (
                -max(d.priority_score for d in item[1]),
                -sum(d.affected_people_count for d in item[1]),
                item[0],
            ),
        )

        rem_boats = request.rescue_boats
        rem_ambulances = request.ambulances
        rem_med = request.medical_teams
        rem_responders = request.responders

        allocations: list[ZoneAllocation] = []

        for zone_label, zone_dets in ranked_zones:
            zone_dets_sorted = sorted(zone_dets, key=lambda d: -d.priority_score)
            top_score = zone_dets_sorted[0].priority_score
            top_severity = (
                zone_dets_sorted[0].priority_breakdown.severity_level
                if zone_dets_sorted[0].priority_breakdown
                else ("critical" if top_score >= 80 else "high" if top_score >= 65 else "warning")
            )
            people_in_zone = sum(
                max(1, d.affected_people_count) if d.object_class == "person" else d.affected_people_count
                for d in zone_dets_sorted
            )
            road_blocked = any(d.blocked_road_nearby for d in zone_dets_sorted)

            # Boat need rises when roads are blocked and people are stranded
            boats_assigned = 0
            if rem_boats > 0 and (road_blocked or top_score >= 70):
                desired_boats = 2 if people_in_zone >= 4 else 1
                boats_assigned = min(rem_boats, desired_boats)
                rem_boats -= boats_assigned

            # Ambulances assigned to accessible staging points or high-severity zones
            ambulances_assigned = 0
            if rem_ambulances > 0 and (people_in_zone > 0 or top_score >= 65):
                desired_amb = 1 if top_score >= 65 else 0
                ambulances_assigned = min(rem_ambulances, desired_amb)
                rem_ambulances -= ambulances_assigned

            med_assigned = 0
            if rem_med > 0 and people_in_zone > 0:
                desired_med = 2 if people_in_zone >= 4 else 1
                med_assigned = min(rem_med, desired_med)
                rem_med -= med_assigned

            resp_assigned = 0
            if rem_responders > 0:
                desired_resp = 4 if top_score >= 80 else 2 if top_score >= 55 else 1
                resp_assigned = min(rem_responders, desired_resp)
                rem_responders -= resp_assigned

            evidence_ids = [d.id for d in zone_dets_sorted[:4]]
            target_det = zone_dets_sorted[0]
            access_note = (
                "watercraft prioritized due to blocked ground roads"
                if road_blocked
                else "ground corridor partially accessible"
            )
            rationale = (
                f"{zone_label} scored {top_score}/100 with {people_in_zone} affected individual(s) "
                f"across {len(zone_dets_sorted)} detections ({', '.join(evidence_ids)}); {access_note}."
            )

            allocations.append(
                ZoneAllocation(
                    zone_label=zone_label,
                    priority_score=top_score,
                    severity_level=top_severity,
                    assigned_boats=boats_assigned,
                    assigned_ambulances=ambulances_assigned,
                    assigned_medical_teams=med_assigned,
                    assigned_responders=resp_assigned,
                    evidence_ids=evidence_ids,
                    target_coordinate=Coordinate(
                        latitude=target_det.latitude,
                        longitude=target_det.longitude,
                    ),
                    rationale=rationale,
                )
            )

        status_label = (
            "Approved & Finalized by Operator"
            if request.operator_approved
            else "Pending Human Operator Approval"
        )
        notice = (
            "Allocation finalized after explicit operator confirmation."
            if request.operator_approved
            else "Human approval required before dispatching units from staging hubs."
        )

        return ResourceAllocationResponse(
            mission_id=request.mission_id,
            human_approval_required=True,
            plan_finalized=request.operator_approved,
            status_label=status_label,
            allocations=allocations,
            unassigned_resources={
                "rescue_boats": rem_boats,
                "ambulances": rem_ambulances,
                "medical_teams": rem_med,
                "responders": rem_responders,
            },
            notice=notice,
        )
