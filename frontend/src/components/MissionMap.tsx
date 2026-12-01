import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Hospital, Home, Layers, Navigation, ShieldAlert } from 'lucide-react';
import { Detection, Facility, FloodZonePolygon, RoadSegment } from '../types/rescue';
import { getSeverityFromScore } from './SeverityBadge';

interface MissionMapProps {
  center: { latitude: number; longitude: number };
  detections: Detection[];
  facilities: Facility[];
  roads: RoadSegment[];
  floodZones: FloodZonePolygon[];
  selectedDetectionId: string | null;
  onSelectDetection: (id: string) => void;
  reducedMotion: boolean;
}

const SEVERITY_COLORS: Record<string, string> = {
  critical: '#ef4444',
  high: '#f97316',
  warning: '#eab308',
  safe: '#22c55e',
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const MissionMap: React.FC<MissionMapProps> = ({
  center,
  detections,
  facilities,
  roads,
  floodZones,
  selectedDetectionId,
  onSelectDetection,
  reducedMotion,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const googleMapsKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';
  const hasGoogleKey =
    Boolean(googleMapsKey) && !googleMapsKey.toLowerCase().includes('your_google_maps');

  const [engineLabel, setEngineLabel] = useState<'google_maps' | 'leaflet_osm'>(
    hasGoogleKey ? 'google_maps' : 'leaflet_osm',
  );

  // Initialize Leaflet OSM fallback (or if Google Maps script fails to load)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || engineLabel !== 'leaflet_osm') return;

    // Guard for jsdom test environment where canvas/SVG measurement can be absent
    if (typeof window === 'undefined' || navigator.userAgent.includes('jsdom')) {
      return;
    }

    if (!mapRef.current) {
      const map = L.map(el, {
        center: [center.latitude, center.longitude],
        zoom: 15,
        zoomControl: true,
        fadeAnimation: !reducedMotion,
        zoomAnimation: !reducedMotion,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);

      layerGroupRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
    }

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerGroupRef.current = null;
      }
    };
  }, [center.latitude, center.longitude, engineLabel, reducedMotion]);

  // Optional Google Maps loader when VITE_GOOGLE_MAPS_API_KEY is supplied
  useEffect(() => {
    if (!hasGoogleKey || engineLabel !== 'google_maps' || !containerRef.current) return;
    if (navigator.userAgent.includes('jsdom')) {
      setEngineLabel('leaflet_osm');
      return;
    }

    const existingScript = document.getElementById('rescuelens-gmaps-script') as HTMLScriptElement | null;
    const renderGoogleMap = () => {
      const g = (window as unknown as { google?: { maps?: any } }).google;
      if (!g?.maps || !containerRef.current) {
        setEngineLabel('leaflet_osm');
        return;
      }
      const map = new g.maps.Map(containerRef.current, {
        center: { lat: center.latitude, lng: center.longitude },
        zoom: 15,
        mapTypeId: 'hybrid',
      });

      floodZones.forEach((zone) => {
        const color = SEVERITY_COLORS[zone.severity] ?? '#ef4444';
        new g.maps.Polygon({
          paths: zone.coordinates.map((c) => ({ lat: c.latitude, lng: c.longitude })),
          strokeColor: color,
          strokeOpacity: 0.9,
          strokeWeight: 2,
          fillColor: color,
          fillOpacity: 0.2,
          map,
        });
      });

      roads.forEach((road) => {
        const isBlocked = road.status === 'blocked';
        new g.maps.Polyline({
          path: road.coordinates.map((c) => ({ lat: c.latitude, lng: c.longitude })),
          strokeColor: isBlocked ? '#ef4444' : '#38bdf8',
          strokeOpacity: 0.95,
          strokeWeight: isBlocked ? 4 : 5,
          map,
        });
      });

      facilities.forEach((fac) => {
        new g.maps.Marker({
          position: { lat: fac.latitude, lng: fac.longitude },
          map,
          title: `${fac.name} (${fac.kind})`,
        });
      });

      const infoWindow = new g.maps.InfoWindow();
      detections.forEach((det) => {
        const marker = new g.maps.Marker({
          position: { lat: det.latitude, lng: det.longitude },
          map,
          title: `${det.object_class} (${det.priority_score}/100)`,
        });
        marker.addListener('click', () => {
          onSelectDetection(det.id);
          infoWindow.setContent(
            `<div style="color:#0f172a;font-size:12px;"><strong>${escapeHtml(det.object_class)}</strong> (${escapeHtml(det.id)})<br/>Confidence: ${Math.round(
              det.confidence * 100,
            )}% | Priority: ${det.priority_score}/100<br/>Status: ${escapeHtml(
              det.verification_status,
            )}<br/>Coords: ${det.latitude.toFixed(5)}, ${det.longitude.toFixed(5)}</div>`,
          );
          infoWindow.open(map, marker);
        });
      });
    };

    if ((window as unknown as { google?: { maps?: any } }).google?.maps) {
      renderGoogleMap();
      return;
    }

    if (!existingScript) {
      const script = document.createElement('script');
      script.id = 'rescuelens-gmaps-script';
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(googleMapsKey)}`;
      script.async = true;
      script.defer = true;
      script.onload = renderGoogleMap;
      script.onerror = () => setEngineLabel('leaflet_osm');
      document.head.appendChild(script);
    }
  }, [
    center.latitude,
    center.longitude,
    detections,
    engineLabel,
    facilities,
    floodZones,
    googleMapsKey,
    hasGoogleKey,
    onSelectDetection,
    roads,
  ]);

  // Update Leaflet markers/polygons when filtered detections change
  useEffect(() => {
    if (engineLabel !== 'leaflet_osm' || !mapRef.current || !layerGroupRef.current) return;
    const group = layerGroupRef.current;
    group.clearLayers();

    // 1. Flood zone polygons
    floodZones.forEach((zone) => {
      const color = SEVERITY_COLORS[zone.severity] ?? '#ef4444';
      L.polygon(
        zone.coordinates.map((c) => [c.latitude, c.longitude] as [number, number]),
        {
          color,
          weight: 2,
          fillColor: color,
          fillOpacity: 0.22,
        },
      )
        .bindPopup(
          `<strong>${escapeHtml(zone.name)}</strong><br/>Severity: ${escapeHtml(
            zone.severity.toUpperCase(),
          )}<br/>Area: ${zone.area_sq_km} sq km`,
        )
        .addTo(group);
    });

    // 2. Blocked roads & suggested rescue route
    roads.forEach((road) => {
      const isBlocked = road.status === 'blocked';
      L.polyline(
        road.coordinates.map((c) => [c.latitude, c.longitude] as [number, number]),
        {
          color: isBlocked ? '#f87171' : '#38bdf8',
          weight: isBlocked ? 4 : 5,
          dashArray: isBlocked ? '8 6' : undefined,
          opacity: 0.9,
        },
      )
        .bindPopup(
          `<strong>${escapeHtml(road.name)}</strong><br/>Status: ${
            isBlocked ? 'BLOCKED' : 'SUGGESTED RESCUE ROUTE'
          }<br/>${escapeHtml(road.reason)}`,
        )
        .addTo(group);
    });

    // 3. Hospitals, shelters & staging hubs
    facilities.forEach((fac) => {
      const color =
        fac.kind === 'hospital' ? '#60a5fa' : fac.kind === 'shelter' ? '#34d399' : '#a78bfa';
      L.circleMarker([fac.latitude, fac.longitude], {
        radius: 8,
        color: '#ffffff',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.95,
      })
        .bindPopup(
          `<strong>${escapeHtml(fac.name)}</strong><br/>Type: ${escapeHtml(
            fac.kind.replace('_', ' '),
          )}<br/>Capacity: ${fac.capacity_available} (${escapeHtml(fac.status)})`,
        )
        .addTo(group);
    });

    // 4. Object detection markers (with all required fields in popup)
    detections.forEach((det) => {
      const sev = getSeverityFromScore(det.priority_score);
      const color = SEVERITY_COLORS[sev];
      const isSelected = det.id === selectedDetectionId;

      const marker = L.circleMarker([det.latitude, det.longitude], {
        radius: isSelected ? 11 : 8,
        color: isSelected ? '#ffffff' : '#0f172a',
        weight: isSelected ? 3 : 2,
        fillColor: color,
        fillOpacity: 0.95,
      });

      marker.bindPopup(
        `<div style="min-width:210px;font-size:12px;line-height:1.45;">
          <div style="font-weight:700;text-transform:uppercase;">${escapeHtml(
            det.object_class.replace('_', ' '),
          )} &bull; ${escapeHtml(det.id)}</div>
          <div><strong>Confidence:</strong> ${Math.round(det.confidence * 100)}%</div>
          <div><strong>Priority Score:</strong> ${det.priority_score}/100 (${escapeHtml(
            sev.toUpperCase(),
          )})</div>
          <div><strong>Verification:</strong> ${escapeHtml(det.verification_status)}</div>
          <div><strong>Timestamp:</strong> ${escapeHtml(det.timestamp)}</div>
          <div><strong>Coords:</strong> ${det.latitude.toFixed(5)}, ${det.longitude.toFixed(5)}</div>
        </div>`,
      );

      marker.on('click', () => onSelectDetection(det.id));
      marker.addTo(group);
      if (isSelected) {
        marker.openPopup();
      }
    });
  }, [detections, engineLabel, facilities, floodZones, onSelectDetection, roads, selectedDetectionId]);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-slate-300">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500" aria-hidden="true" /> Critical
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-orange-500" aria-hidden="true" /> High
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-yellow-400" aria-hidden="true" /> Warning
          </span>
          <span className="inline-flex items-center gap-1">
            <Hospital className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" /> Hospital
          </span>
          <span className="inline-flex items-center gap-1">
            <Home className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" /> Shelter
          </span>
          <span className="inline-flex items-center gap-1">
            <ShieldAlert className="h-3.5 w-3.5 text-red-400" aria-hidden="true" /> Blocked Road
          </span>
          <span className="inline-flex items-center gap-1">
            <Navigation className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" /> Rescue Route
          </span>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded border border-command-border bg-command-elevated px-2.5 py-1 text-[11px] text-slate-300">
          <Layers className="h-3 w-3 text-sky-300" aria-hidden="true" />
          Map Engine:{' '}
          {engineLabel === 'google_maps' ? 'Google Maps API' : 'OpenStreetMap / Leaflet Fallback'}
        </span>
      </div>

      <div
        ref={containerRef}
        role="region"
        aria-label="Interactive flood disaster geospatial map showing affected polygons, detections, hospitals, shelters, blocked roads, and suggested rescue route"
        className="h-[360px] w-full overflow-hidden rounded-xl border border-command-border bg-[#081121] sm:h-[430px]"
      />
    </div>
  );
};

export default MissionMap;
