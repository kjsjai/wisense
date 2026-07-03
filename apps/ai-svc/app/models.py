"""Pydantic DTOs — mirror packages/shared/src/types.ts (SensingEvent etc.).

Keep field names snake_case here and camelCase in TypeScript; the NestJS
HttpAnalyticsProvider owns the mapping at the boundary.
"""

from pydantic import BaseModel, Field


class SensingEventIn(BaseModel):
    sensor_id: str
    zone_id: str
    ts: str
    presence: bool
    motion_score: float = Field(ge=0, le=1)
    device_count: int = Field(ge=0)
    signal_quality: float = Field(ge=0, le=1)


class OccupancyRequest(BaseModel):
    zone_id: str
    bucket: str = "hour"  # minute | hour | day
    events: list[SensingEventIn]


class OccupancyPoint(BaseModel):
    ts: str
    occupancy_estimate: float
    motion_score: float


class OccupancyResponse(BaseModel):
    zone_id: str
    points: list[OccupancyPoint]
    trend: str  # rising | falling | stable


class AnomalyRequest(BaseModel):
    events: list[SensingEventIn]
    detection_sensitivity: float = Field(default=0.5, ge=0, le=1)


class AnomalyFlagOut(BaseModel):
    ts: str
    zone_id: str
    kind: str  # variance-spike | after-hours-presence | sensor-dropout
    detail: str


class AnomalyResponse(BaseModel):
    flags: list[AnomalyFlagOut]
