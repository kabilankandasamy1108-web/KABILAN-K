"""Export & reporting service: GeoJSON, privacy-safe CSV, and printable HTML Incident Report."""

from __future__ import annotations

import csv
import html
import io

from app.models.schemas import Mission


def build_geojson(mission: Mission, public_view: bool = False) -> dict:
    """Create a valid RFC 7946 GeoJSON FeatureCollection for detections, zones, and facilities."""
    features: list[dict] = []

    for det in mission.detections:
        if det.verification_status == "rejected":
            continue
        notes = (
            "[Redacted in public privacy mode]"
            if (public_view and det.privacy_sensitive)
            else det.notes
        )
        features.append(
            {
                "type": "Feature",
                "id": det.id,
                "geometry": {
                    "type": "Point",
                    "coordinates": [det.longitude, det.latitude],
                },
                "properties": {
                    "feature_type": "detection",
                    "id": det.id,
                    "object_class": det.object_class,
                    "confidence": det.confidence,
                    "bounding_box": det.bounding_box,
                    "timestamp": det.timestamp,
                    "priority_score": det.priority_score,
                    "verification_status": det.verification_status,
                    "source": det.source,
                    "zone_label": det.zone_label,
                    "privacy_redacted": bool(public_view and det.privacy_sensitive),
                    "notes": notes,
                },
            }
        )

    for zone in mission.flood_zones:
        ring = [[pt.longitude, pt.latitude] for pt in zone.coordinates]
        if ring and ring[0] != ring[-1]:
            ring.append(ring[0])
        features.append(
            {
                "type": "Feature",
                "id": zone.id,
                "geometry": {
                    "type": "Polygon",
                    "coordinates": [ring],
                },
                "properties": {
                    "feature_type": "flood_zone",
                    "name": zone.name,
                    "severity": zone.severity,
                    "area_sq_km": zone.area_sq_km,
                },
            }
        )

    for fac in mission.facilities:
        features.append(
            {
                "type": "Feature",
                "id": fac.id,
                "geometry": {
                    "type": "Point",
                    "coordinates": [fac.longitude, fac.latitude],
                },
                "properties": {
                    "feature_type": "facility",
                    "name": fac.name,
                    "kind": fac.kind,
                    "status": fac.status,
                    "capacity_available": fac.capacity_available,
                },
            }
        )

    return {
        "type": "FeatureCollection",
        "properties": {
            "mission_id": mission.id,
            "mission_name": mission.name,
            "inference_mode": mission.inference_mode,
            "public_view": public_view,
        },
        "features": features,
    }


def build_csv(mission: Mission, public_view: bool = False) -> str:
    """Export detections to CSV, redacting privacy-sensitive fields when public_view=True."""
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "id",
            "object_class",
            "confidence",
            "bounding_box",
            "latitude",
            "longitude",
            "timestamp",
            "priority_score",
            "verification_status",
            "source",
            "zone_label",
            "nearest_hospital",
            "nearest_shelter",
            "notes",
        ]
    )

    for det in mission.detections:
        notes = (
            "[Redacted in public view]"
            if (public_view and det.privacy_sensitive)
            else det.notes
        )
        # Prevent spreadsheet formula injection
        safe_notes = f"'{notes}" if notes.startswith(("=", "+", "-", "@")) else notes
        writer.writerow(
            [
                det.id,
                det.object_class,
                det.confidence,
                ";".join(str(v) for v in det.bounding_box),
                det.latitude,
                det.longitude,
                det.timestamp,
                det.priority_score,
                det.verification_status,
                det.source,
                det.zone_label,
                det.nearest_hospital_name,
                det.nearest_shelter_name,
                safe_notes,
            ]
        )
    return output.getvalue()


def build_printable_html_report(mission: Mission, public_view: bool = False) -> str:
    """Generate a self-contained printable HTML/PDF-friendly incident report with escaped text."""
    esc = html.escape
    det_rows = []
    for det in mission.detections:
        notes = (
            "[Redacted for public privacy mode]"
            if (public_view and det.privacy_sensitive)
            else det.notes
        )
        det_rows.append(
            "<tr>"
            f"<td>{esc(det.id)}</td>"
            f"<td>{esc(det.object_class)}</td>"
            f"<td>{det.priority_score}/100</td>"
            f"<td>{int(det.confidence * 100)}%</td>"
            f"<td>{det.latitude:.5f}, {det.longitude:.5f}</td>"
            f"<td>{esc(det.verification_status)}</td>"
            f"<td>{esc(notes)}</td>"
            "</tr>"
        )

    plan_items = "".join(
        "<li>"
        f"<strong>P{act.priority}: {esc(act.action)}</strong> "
        f"({act.location.latitude:.4f}, {act.location.longitude:.4f}) — {esc(act.reason)} "
        f"<em>[Evidence: {esc(', '.join(act.evidence_ids))}]</em>"
        "</li>"
        for act in mission.rescue_plan.priority_actions
    )

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>RescueLens AI Incident Report — {esc(mission.name)}</title>
  <style>
    body {{ font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 2rem; line-height: 1.5; }}
    header {{ border-bottom: 2px solid #1e293b; padding-bottom: 1rem; margin-bottom: 1.5rem; }}
    .meta {{ color: #475569; font-size: 0.9rem; }}
    .notice {{ background: #fef3c7; border-left: 4px solid #d97706; padding: 0.75rem 1rem; margin: 1rem 0; }}
    table {{ width: 100%; border-collapse: collapse; margin-top: 1rem; font-size: 0.88rem; }}
    th, td {{ border: 1px solid #cbd5e1; padding: 0.5rem; text-align: left; }}
    th {{ background: #f1f5f9; }}
    @media print {{ body {{ margin: 0.5in; }} }}
  </style>
</head>
<body>
  <header>
    <h1>RescueLens AI — Flood Disaster Incident Report</h1>
    <div class="meta">
      Mission: <strong>{esc(mission.name)}</strong> ({esc(mission.id)}) |
      Region: {esc(mission.region)} |
      Inference Mode: {esc(mission.inference_mode)} |
      Plan Source: {esc(mission.rescue_plan.plan_source)} |
      Privacy Mode: {"Public Redacted" if public_view else "Operator Full"}
    </div>
  </header>

  <div class="notice">
    <strong>Human Review Notice:</strong> {esc(mission.rescue_plan.human_review_notice)}
    AI-assisted recommendations are evidence-based estimates requiring trained operator approval.
  </div>

  <h2>1. Operational Summary</h2>
  <ul>
    <li>People Detected: {mission.summary.people_detected}</li>
    <li>Vehicles Detected: {mission.summary.vehicles_detected}</li>
    <li>Damaged Buildings: {mission.summary.damaged_buildings}</li>
    <li>Estimated Flooded Area: {mission.summary.flooded_area_sq_km} sq km</li>
    <li>Critical Alerts (score &ge; 80): {mission.summary.critical_alerts}</li>
    <li>Demo Mean Positional Error: &plusmn;{mission.summary.mean_positional_error_m} m ({esc(mission.summary.positional_error_disclaimer)})</li>
  </ul>

  <h2>2. Gemini Response Agent Plan ({esc(mission.rescue_plan.risk_level.upper())})</h2>
  <p><strong>Recommended Route:</strong> {esc(mission.rescue_plan.recommended_route)}</p>
  <p><strong>Resources Needed:</strong> {esc(", ".join(mission.rescue_plan.resources_needed))}</p>
  <ol>{plan_items}</ol>

  <h2>3. Georeferenced Detections</h2>
  <table>
    <thead>
      <tr>
        <th>ID</th><th>Class</th><th>Priority</th><th>Confidence</th>
        <th>Coordinates</th><th>Verification</th><th>Notes</th>
      </tr>
    </thead>
    <tbody>
      {"".join(det_rows)}
    </tbody>
  </table>
</body>
</html>"""
