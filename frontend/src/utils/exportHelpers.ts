import { Mission } from '../types/rescue';

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadGeoJson(mission: Mission, publicView: boolean): void {
  const features = [
    ...mission.detections
      .filter((d) => d.verification_status !== 'rejected')
      .map((d) => ({
        type: 'Feature',
        id: d.id,
        geometry: { type: 'Point', coordinates: [d.longitude, d.latitude] },
        properties: {
          feature_type: 'detection',
          id: d.id,
          object_class: d.object_class,
          confidence: d.confidence,
          bounding_box: d.bounding_box,
          timestamp: d.timestamp,
          priority_score: d.priority_score,
          verification_status: d.verification_status,
          source: d.source,
          privacy_redacted: Boolean(publicView && d.privacy_sensitive),
          notes: publicView && d.privacy_sensitive ? '[Redacted in public privacy mode]' : d.notes,
        },
      })),
    ...mission.flood_zones.map((z) => {
      const ring = z.coordinates.map((c) => [c.longitude, c.latitude]);
      if (ring.length > 0) ring.push(ring[0]);
      return {
        type: 'Feature',
        id: z.id,
        geometry: { type: 'Polygon', coordinates: [ring] },
        properties: {
          feature_type: 'flood_zone',
          name: z.name,
          severity: z.severity,
          area_sq_km: z.area_sq_km,
        },
      };
    }),
  ];

  const payload = {
    type: 'FeatureCollection',
    properties: {
      mission_id: mission.id,
      mission_name: mission.name,
      inference_mode: mission.inference_mode,
      public_view: publicView,
    },
    features,
  };

  triggerDownload(`${mission.id}_detections.geojson`, JSON.stringify(payload, null, 2), 'application/geo+json');
}

export function downloadCsv(mission: Mission, publicView: boolean): void {
  const headers = [
    'id',
    'object_class',
    'confidence',
    'bounding_box',
    'latitude',
    'longitude',
    'timestamp',
    'priority_score',
    'verification_status',
    'source',
    'zone_label',
    'notes',
  ];

  const escapeCsv = (val: string | number) => {
    const str = String(val).replace(/"/g, '""');
    const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
    return `"${safe}"`;
  };

  const rows = mission.detections.map((d) => [
    d.id,
    d.object_class,
    d.confidence,
    d.bounding_box.join(';'),
    d.latitude,
    d.longitude,
    d.timestamp,
    d.priority_score,
    d.verification_status,
    d.source,
    d.zone_label,
    publicView && d.privacy_sensitive ? '[Redacted in public view]' : d.notes,
  ]);

  const csvContent = [headers.join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n');
  triggerDownload(`${mission.id}_detections.csv`, csvContent, 'text/csv;charset=utf-8');
}

export function openPrintableReport(mission: Mission, publicView: boolean, apiBaseUrl: string, backendConnected: boolean): void {
  if (backendConnected) {
    window.open(
      `${apiBaseUrl}/api/export/${encodeURIComponent(mission.id)}/report?public_view=${publicView}`,
      '_blank',
      'noopener,noreferrer',
    );
    return;
  }

  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const rowsHtml = mission.detections
    .map(
      (d) =>
        `<tr><td>${esc(d.id)}</td><td>${esc(d.object_class)}</td><td>${d.priority_score}/100</td><td>${Math.round(
          d.confidence * 100,
        )}%</td><td>${d.latitude.toFixed(5)}, ${d.longitude.toFixed(5)}</td><td>${esc(
          d.verification_status,
        )}</td><td>${esc(publicView && d.privacy_sensitive ? '[Redacted in public view]' : d.notes)}</td></tr>`,
    )
    .join('');

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>RescueLens AI Report</title>
  <style>body{font-family:system-ui,sans-serif;margin:2rem;color:#0f172a}table{width:100%;border-collapse:collapse;margin-top:1rem}th,td{border:1px solid #cbd5e1;padding:6px;text-align:left;font-size:13px}th{background:#f1f5f9}.notice{background:#fef3c7;border-left:4px solid #d97706;padding:10px;margin:12px 0}</style>
  </head><body><h1>RescueLens AI — Incident Report</h1><p><strong>${esc(mission.name)}</strong> | Mode: ${esc(
    mission.inference_mode,
  )} | Privacy: ${publicView ? 'Public Redacted' : 'Operator Full'}</p>
  <div class="notice">${esc(mission.rescue_plan.human_review_notice)}</div>
  <p><strong>Route:</strong> ${esc(mission.rescue_plan.recommended_route)}</p>
  <table><thead><tr><th>ID</th><th>Class</th><th>Priority</th><th>Confidence</th><th>Coordinates</th><th>Verification</th><th>Notes</th></tr></thead><tbody>${rowsHtml}</tbody></table>
  <script>window.print()</script></body></html>`;

  triggerDownload(`${mission.id}_incident_report.html`, html, 'text/html;charset=utf-8');
}
