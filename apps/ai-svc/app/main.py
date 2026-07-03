"""WiSense AI service (ai-svc) — VPS ONLY.

FastAPI analytics service called by the NestJS API when AI_MODE=http.
Local Windows development NEVER runs this: the API's MockAnalyticsProvider
serves the same response shapes in-process (see docs/architecture.md).

Heavy dependencies (statsmodels, ortools) are optional extras installed in
the Docker image only when needed — see requirements.txt.
"""

from fastapi import FastAPI

from .models import (
    AnomalyRequest,
    AnomalyResponse,
    OccupancyRequest,
    OccupancyResponse,
)

app = FastAPI(
    title="WiSense AI Service",
    version="0.1.0",
    description="Wi-Fi sensing analytics: occupancy trends and anomaly detection",
)


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "service": "wisense-ai-svc"}


@app.post("/analyze/occupancy", response_model=OccupancyResponse)
def analyze_occupancy(req: OccupancyRequest) -> OccupancyResponse:
    """Occupancy trend analysis over a window of sensing events.

    TODO(impl): statsmodels seasonal decomposition (trend/seasonality) over
    the event series; return bucketed occupancy estimates + trend labels.
    """
    return OccupancyResponse(zone_id=req.zone_id, points=[], trend="stable")


@app.post("/analyze/anomalies", response_model=AnomalyResponse)
def analyze_anomalies(req: AnomalyRequest) -> AnomalyResponse:
    """Anomaly detection over sensing events.

    TODO(impl): variance-spike detection and after-hours presence rules;
    optionally OR-Tools for sensor placement/coverage optimization as a
    separate endpoint later.
    """
    return AnomalyResponse(flags=[])
