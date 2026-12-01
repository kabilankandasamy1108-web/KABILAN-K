"""Geo Agent: estimates ground coordinates from UAV telemetry + bounding boxes and locates nearby facilities."""

from __future__ import annotations

import math
from dataclasses import dataclass

from app.models.schemas import Detection, Facility, RoadSegment, TelemetryMetadata


@dataclass(frozen=True)
class GeoProjectionResult:
    latitude: float
    longitude: float
    metadata_valid: bool
    warning: str | None = None


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate great-circle distance in kilometers between two WGS84 points."""
    earth_radius_km = 6371.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)

    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return earth_radius_km * c


class GeoreferenceService:
    """Projects pixel bounding boxes to WGS84 coordinates and computes geospatial context."""

    @staticmethod
    def validate_telemetry(metadata: TelemetryMetadata) -> tuple[bool, str | None]:
        if metadata.latitude is None or metadata.longitude is None:
            return False, "Missing UAV GPS coordinates in telemetry metadata; cannot project absolute location."
        if not (-90.0 <= metadata.latitude <= 90.0) or not (-180.0 <= metadata.longitude <= 180.0):
            return False, "Out-of-range GPS coordinates in telemetry metadata."
        return True, None

    def project_bounding_box(
        self,
        metadata: TelemetryMetadata,
        bounding_box: list[int],
    ) -> GeoProjectionResult:
        """Estimate ground latitude/longitude from camera telemetry and [x1, y1, x2, y2]."""
        valid, warning = self.validate_telemetry(metadata)
        if not valid or metadata.latitude is None or metadata.longitude is None:
            raise ValueError(warning or "Invalid GPS metadata")

        x1, y1, x2, y2 = bounding_box
        cx = (x1 + x2) / 2.0
        cy = (y1 + y2) / 2.0

        # Normalized offsets from optical frame center in [-0.5, 0.5]
        nx = (cx / metadata.image_width) - 0.5
        ny = 0.5 - (cy / metadata.image_height)

        # Ground footprint span approximated from altitude and camera horizontal FOV
        fov_rad = math.radians(metadata.fov_deg)
        pitch_factor = max(0.35, abs(math.sin(math.radians(metadata.pitch_deg))))
        ground_width_m = 2.0 * metadata.altitude_m * math.tan(fov_rad / 2.0) / pitch_factor
        aspect = metadata.image_height / metadata.image_width
        ground_height_m = ground_width_m * aspect

        local_east_m = nx * ground_width_m
        local_north_m = ny * ground_height_m

        # Rotate local image frame by UAV yaw (clockwise from North)
        yaw_rad = math.radians(metadata.yaw_deg)
        north_m = local_north_m * math.cos(yaw_rad) - local_east_m * math.sin(yaw_rad)
        east_m = local_north_m * math.sin(yaw_rad) + local_east_m * math.cos(yaw_rad)

        meters_per_deg_lat = 111_320.0
        meters_per_deg_lon = max(1e-5, 111_320.0 * math.cos(math.radians(metadata.latitude)))

        est_lat = round(metadata.latitude + (north_m / meters_per_deg_lat), 6)
        est_lon = round(metadata.longitude + (east_m / meters_per_deg_lon), 6)

        return GeoProjectionResult(
            latitude=est_lat,
            longitude=est_lon,
            metadata_valid=True,
            warning=None,
        )

    def enrich_detections(
        self,
        detections: list[Detection],
        facilities: list[Facility],
        roads: list[RoadSegment],
        telemetry: TelemetryMetadata | None = None,
        reproject_from_telemetry: bool = False,
    ) -> list[Detection]:
        """Attach nearest hospital/shelter distances and blocked-road proximity to detections."""
        hospitals = [f for f in facilities if f.kind == "hospital"]
        shelters = [f for f in facilities if f.kind == "shelter"]
        safe_facilities = hospitals + shelters
        blocked_roads = [r for r in roads if r.status == "blocked"]

        enriched: list[Detection] = []
        for det in detections:
            lat, lon = det.latitude, det.longitude
            if reproject_from_telemetry and telemetry is not None:
                valid, _ = self.validate_telemetry(telemetry)
                if valid:
                    projected = self.project_bounding_box(telemetry, det.bounding_box)
                    lat, lon = projected.latitude, projected.longitude

            nearest_hosp_name = "N/A"
            if hospitals:
                nearest_hosp = min(
                    hospitals,
                    key=lambda f: haversine_km(lat, lon, f.latitude, f.longitude),
                )
                nearest_hosp_name = nearest_hosp.name

            nearest_shlt_name = "N/A"
            if shelters:
                nearest_shlt = min(
                    shelters,
                    key=lambda f: haversine_km(lat, lon, f.latitude, f.longitude),
                )
                nearest_shlt_name = nearest_shlt.name

            nearest_fac_km = 1.2
            if safe_facilities:
                nearest_fac_km = round(
                    min(haversine_km(lat, lon, f.latitude, f.longitude) for f in safe_facilities),
                    2,
                )

            road_blocked_flag = det.blocked_road_nearby
            if not road_blocked_flag and blocked_roads:
                for road in blocked_roads:
                    if any(haversine_km(lat, lon, pt.latitude, pt.longitude) <= 0.35 for pt in road.coordinates):
                        road_blocked_flag = True
                        break

            enriched.append(
                det.model_copy(
                    update={
                        "latitude": lat,
                        "longitude": lon,
                        "nearest_facility_km": nearest_fac_km,
                        "nearest_hospital_name": nearest_hosp_name,
                        "nearest_shelter_name": nearest_shlt_name,
                        "blocked_road_nearby": road_blocked_flag,
                    }
                )
            )
        return enriched
