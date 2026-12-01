"""Storage abstraction designed for local JSON first and Firestore/GCS later."""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Dict

from app.models.schemas import Mission


class StorageBackend(ABC):
    """Abstract mission & artifact persistence contract."""

    @abstractmethod
    def get_mission(self, mission_id: str) -> Mission | None:
        raise NotImplementedError

    @abstractmethod
    def save_mission(self, mission: Mission) -> None:
        raise NotImplementedError

    @abstractmethod
    def list_mission_ids(self) -> list[str]:
        raise NotImplementedError


class LocalJsonStorageBackend(StorageBackend):
    """In-memory / JSON-compatible storage backend for demo and local dev."""

    def __init__(self) -> None:
        self._missions: Dict[str, Mission] = {}

    def get_mission(self, mission_id: str) -> Mission | None:
        return self._missions.get(mission_id)

    def save_mission(self, mission: Mission) -> None:
        self._missions[mission.id] = mission

    def list_mission_ids(self) -> list[str]:
        return list(self._missions.keys())


class CloudStorageAdapterStub(StorageBackend):
    """Adapter blueprint for future Firebase/Firestore + Google Cloud Storage integration."""

    def __init__(self, project_id: str | None = None, bucket_name: str | None = None) -> None:
        self.project_id = project_id
        self.bucket_name = bucket_name

    def get_mission(self, mission_id: str) -> Mission | None:
        raise RuntimeError(
            "CloudStorageAdapterStub is a connector blueprint. Set STORAGE_PROVIDER=local_json "
            "or wire google-cloud-firestore and google-cloud-storage credentials."
        )

    def save_mission(self, mission: Mission) -> None:
        raise RuntimeError("CloudStorageAdapterStub save_mission requires cloud credentials.")

    def list_mission_ids(self) -> list[str]:
        return []
