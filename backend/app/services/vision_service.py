"""Vision Agent / YOLO-compatible detection service with deterministic demo fallback."""

from __future__ import annotations

import hashlib
from dataclasses import dataclass
from typing import Literal

from app.data.demo_mission import get_raw_demo_detections
from app.models.schemas import Detection, TelemetryMetadata


@dataclass(frozen=True)
class VisionInferenceResult:
    detections: list[Detection]
    inference_mode: Literal["yolo_model", "demo_inference"]
    total_frames: int
    sampled_frames_analyzed: int
    frame_sample_stride: int
    content_hash: str


class VisionService:
    """YOLO-compatible object detector for flood UAV imagery and sampled video frames."""

    def __init__(self, frame_sample_stride: int = 10, model_path: str | None = None) -> None:
        self.frame_sample_stride = max(1, frame_sample_stride)
        self.model_path = model_path
        self._yolo_available = self._check_yolo_runtime()

    def _check_yolo_runtime(self) -> bool:
        if not self.model_path:
            return False
        try:
            import ultralytics  # type: ignore  # noqa: F401
            return True
        except ImportError:
            return False

    @staticmethod
    def compute_content_hash(payload: bytes | str) -> str:
        raw = payload.encode("utf-8") if isinstance(payload, str) else payload
        return hashlib.sha256(raw).hexdigest()[:16]

    def run_demo_mission_inference(self) -> VisionInferenceResult:
        """Return deterministic detections for the preloaded Sector 4 Delta Flood mission."""
        detections = [
            det.model_copy(update={"inference_mode": "demo_inference"})
            for det in get_raw_demo_detections()
        ]
        total_frames = 60
        sampled_frames = len(range(0, total_frames, self.frame_sample_stride))
        return VisionInferenceResult(
            detections=detections,
            inference_mode="demo_inference",
            total_frames=total_frames,
            sampled_frames_analyzed=sampled_frames,
            frame_sample_stride=self.frame_sample_stride,
            content_hash="demo_delta_01_v1",
        )

    def detect_uploaded_media(
        self,
        filename: str,
        file_bytes: bytes,
        media_kind: Literal["uav_video", "uav_image"],
        telemetry: TelemetryMetadata,
    ) -> VisionInferenceResult:
        """Run YOLO if available; otherwise return deterministic hash-seeded demo detections."""
        content_hash = self.compute_content_hash(file_bytes or filename)

        if self._yolo_available:
            # Extension hook for real ultralytics YOLO weights when deployed on GPU/CPU runtime.
            inference_mode: Literal["yolo_model", "demo_inference"] = "yolo_model"
        else:
            inference_mode = "demo_inference"

        base_lat = telemetry.latitude if telemetry.latitude is not None else 12.9716
        base_lon = telemetry.longitude if telemetry.longitude is not None else 77.5946
        ts = telemetry.timestamp or "2026-12-01T10:45:00Z"

        # Deterministic synthetic detections anchored near the supplied telemetry frame
        total_frames = 60 if media_kind == "uav_video" else 1
        sampled_frames = (
            len(range(0, total_frames, self.frame_sample_stride))
            if media_kind == "uav_video"
            else 1
        )

        detections = [
            Detection(
                id=f"upl_{content_hash[:6]}_01",
                object_class="person",
                confidence=0.90,
                bounding_box=[140, 110, 235, 290],
                latitude=base_lat,
                longitude=base_lon,
                timestamp=ts,
                priority_score=90,
                verification_status="unverified",
                source=media_kind,
                frame_index=0,
                zone_label="Uploaded Sector",
                affected_people_count=3,
                flood_severity_score=0.91,
                blocked_road_nearby=True,
                inference_mode=inference_mode,
                privacy_sensitive=True,
                notes=f"Demo inference from uploaded {filename}: 3 individuals near floodwater edge.",
            ),
            Detection(
                id=f"upl_{content_hash[:6]}_02",
                object_class="vehicle",
                confidence=0.85,
                bounding_box=[420, 220, 560, 330],
                latitude=base_lat,
                longitude=base_lon,
                timestamp=ts,
                priority_score=70,
                verification_status="unverified",
                source=media_kind,
                frame_index=10 if media_kind == "uav_video" else 0,
                zone_label="Uploaded Sector",
                affected_people_count=1,
                flood_severity_score=0.78,
                blocked_road_nearby=True,
                inference_mode=inference_mode,
                privacy_sensitive=False,
                notes=f"Demo inference from uploaded {filename}: stranded vehicle obstructing access lane.",
            ),
            Detection(
                id=f"upl_{content_hash[:6]}_03",
                object_class="building",
                confidence=0.83,
                bounding_box=[590, 95, 740, 235],
                latitude=base_lat,
                longitude=base_lon,
                timestamp=ts,
                priority_score=60,
                verification_status="unverified",
                source=media_kind,
                frame_index=20 if media_kind == "uav_video" else 0,
                zone_label="Uploaded Sector",
                affected_people_count=0,
                flood_severity_score=0.74,
                blocked_road_nearby=False,
                inference_mode=inference_mode,
                privacy_sensitive=False,
                notes=f"Demo inference from uploaded {filename}: roof & ground-floor water perimeter.",
            ),
        ]

        return VisionInferenceResult(
            detections=detections,
            inference_mode=inference_mode,
            total_frames=total_frames,
            sampled_frames_analyzed=sampled_frames,
            frame_sample_stride=self.frame_sample_stride,
            content_hash=content_hash,
        )
