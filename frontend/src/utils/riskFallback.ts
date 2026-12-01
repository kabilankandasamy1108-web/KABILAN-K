import {
  Detection,
  Mission,
  ResourceAllocationRequest,
  ResourceAllocationResponse,
  ZoneAllocation,
} from '../types/rescue';

/** Client-side explainable allocator mirror so tests & offline demo mode work identically to backend. */
export function computeResourceAllocation(
  mission: Mission,
  request: ResourceAllocationRequest,
): ResourceAllocationResponse {
  const active = mission.detections.filter((d) => d.verification_status !== 'rejected');
  const grouped = new Map<string, Detection[]>();
  for (const det of active) {
    const list = grouped.get(det.zone_label) ?? [];
    list.push(det);
    grouped.set(det.zone_label, list);
  }

  const rankedZones = Array.from(grouped.entries()).sort((a, b) => {
    const maxA = Math.max(...a[1].map((d) => d.priority_score));
    const maxB = Math.max(...b[1].map((d) => d.priority_score));
    if (maxB !== maxA) return maxB - maxA;
    const pplA = a[1].reduce((acc, d) => acc + d.affected_people_count, 0);
    const pplB = b[1].reduce((acc, d) => acc + d.affected_people_count, 0);
    return pplB - pplA;
  });

  let remBoats = Math.max(0, request.rescue_boats);
  let remAmb = Math.max(0, request.ambulances);
  let remMed = Math.max(0, request.medical_teams);
  let remResp = Math.max(0, request.responders);

  const allocations: ZoneAllocation[] = rankedZones.map(([zoneLabel, dets]) => {
    const sorted = [...dets].sort((a, b) => b.priority_score - a.priority_score);
    const top = sorted[0];
    const topScore = top.priority_score;
    const severity =
      top.priority_breakdown?.severity_level ??
      (topScore >= 80 ? 'critical' : topScore >= 65 ? 'high' : topScore >= 45 ? 'warning' : 'safe');

    const peopleInZone = sorted.reduce(
      (sum, d) => sum + (d.object_class === 'person' ? Math.max(1, d.affected_people_count) : d.affected_people_count),
      0,
    );
    const roadBlocked = sorted.some((d) => d.blocked_road_nearby);

    let assignedBoats = 0;
    if (remBoats > 0 && (roadBlocked || topScore >= 70)) {
      assignedBoats = Math.min(remBoats, peopleInZone >= 4 ? 2 : 1);
      remBoats -= assignedBoats;
    }

    let assignedAmb = 0;
    if (remAmb > 0 && (peopleInZone > 0 || topScore >= 65)) {
      assignedAmb = Math.min(remAmb, topScore >= 65 ? 1 : 0);
      remAmb -= assignedAmb;
    }

    let assignedMed = 0;
    if (remMed > 0 && peopleInZone > 0) {
      assignedMed = Math.min(remMed, peopleInZone >= 4 ? 2 : 1);
      remMed -= assignedMed;
    }

    let assignedResp = 0;
    if (remResp > 0) {
      const desired = topScore >= 80 ? 4 : topScore >= 55 ? 2 : 1;
      assignedResp = Math.min(remResp, desired);
      remResp -= assignedResp;
    }

    const evidenceIds = sorted.slice(0, 4).map((d) => d.id);
    const accessNote = roadBlocked
      ? 'watercraft prioritized due to blocked ground roads'
      : 'ground corridor partially accessible';

    return {
      zone_label: zoneLabel,
      priority_score: topScore,
      severity_level: severity,
      assigned_boats: assignedBoats,
      assigned_ambulances: assignedAmb,
      assigned_medical_teams: assignedMed,
      assigned_responders: assignedResp,
      evidence_ids: evidenceIds,
      target_coordinate: { latitude: top.latitude, longitude: top.longitude },
      rationale: `${zoneLabel} scored ${topScore}/100 with ${peopleInZone} affected individual(s) across ${sorted.length} detections (${evidenceIds.join(', ')}); ${accessNote}.`,
    };
  });

  return {
    mission_id: mission.id,
    human_approval_required: true,
    plan_finalized: request.operator_approved,
    status_label: request.operator_approved
      ? 'Approved & Finalized by Operator'
      : 'Pending Human Operator Approval',
    allocations,
    unassigned_resources: {
      rescue_boats: remBoats,
      ambulances: remAmb,
      medical_teams: remMed,
      responders: remResp,
    },
    notice: request.operator_approved
      ? 'Allocation finalized after explicit operator confirmation.'
      : 'Human approval required before dispatching units from staging hubs.',
  };
}
