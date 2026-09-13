"""All FastAPI routes. The frontend talks ONLY to these endpoints — external
APIs (RailRadar/OpenWeather) are reached exclusively by the backend."""
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models import PredictionSnapshot, RoutePoint, Train, TrainStateSnapshot, WeatherSnapshot
from app.services import refresh_service, simulation_service, track_service
from app.services.event_service import recent_events
from app.services.prediction_service import run_prediction
from app.services.railradar_service import ExternalAPIError
from app.services.weather_service import WEATHER_SCENARIOS, _simulate, get_weather
from app.utils.serialize import to_jsonable
from app.utils.timeutil import aware_utc, utcnow

router = APIRouter(prefix="/api")


# --------------------------------------------------------------------------
# Schemas (request bodies)
# --------------------------------------------------------------------------
class DelaySimBody(BaseModel):
    minutes: float = Field(ge=-60, le=60, description="Delay to inject, e.g. 5/10/15/20")


class WeatherSimBody(BaseModel):
    scenario: str = Field(description="normal | light_rain | heavy_rain | severe")


class ScenarioBody(BaseModel):
    speed: str | None = None      # normal | reduced | very_low
    dwell: str | None = None      # normal | extended | early
    network: str | None = None    # normal | moderate | high
    signal: str | None = None     # normal | minor
    track: str | None = None      # available | restricted


class RecoverySimBody(BaseModel):
    minutes: float = Field(default=3.0, ge=0, le=20)


class TrackBody(BaseModel):
    train_number: str = Field(description="4-5 digit train number, e.g. 12951")
    live: bool = Field(default=False, description="Enable live tracking immediately")


class LiveToggleBody(BaseModel):
    enabled: bool


# --------------------------------------------------------------------------
# Helpers
# --------------------------------------------------------------------------
def _train_or_404(db: Session, train_number: str) -> Train:
    train = db.query(Train).filter(Train.train_number == train_number).first()
    if train is None:
        raise HTTPException(status_code=404, detail=f"Train {train_number} not found.")
    return train


def _latest_snapshot(db: Session, train: Train) -> TrainStateSnapshot | None:
    snap = (
        db.query(TrainStateSnapshot)
        .filter(TrainStateSnapshot.train_id == train.id)
        .order_by(TrainStateSnapshot.timestamp.desc())
        .first()
    )
    if snap:
        snap.timestamp = aware_utc(snap.timestamp)
    return snap


def _latest_weather_snapshot(db: Session, train: Train) -> WeatherSnapshot | None:
    return (
        db.query(WeatherSnapshot)
        .filter(WeatherSnapshot.train_id == train.id)
        .order_by(WeatherSnapshot.timestamp.desc())
        .first()
    )


def _scenario_state(db: Session, train: Train) -> dict:
    sim = simulation_service.get_or_create_state(db, train)
    return {"scenario": dict(sim.scenario or {}), "injected_delay": sim.injected_delay_minutes}


def _weather_payload(db: Session, train: Train) -> dict:
    """Serves cached/simulated weather WITHOUT spending an external call from
    a GET; only the refresh pipeline fetches live weather (TTL-guarded)."""
    state = _scenario_state(db, train)
    scenario_weather = state["scenario"].get("weather")
    if scenario_weather:
        snap = _latest_snapshot(db, train)
        result = _simulate(scenario_weather, snap.current_station_name if snap else None)
        return result.to_dict()
    stored = _latest_weather_snapshot(db, train)
    if stored is None:
        if refresh_service.effective_mode(db, train) == "DEMO":
            snap = _latest_snapshot(db, train)
            return _simulate("normal", snap.current_station_name if snap else None).to_dict()
        return {
            "location": None, "weather_condition": "Unavailable",
            "weather_risk_score": 0.0, "weather_risk_label": "NO DATA",
            "risk_reason": "no weather observation yet — trigger a refresh",
            "is_simulated": False, "source": "UNAVAILABLE",
        }
    return {
        "location": stored.location, "temperature": stored.temperature,
        "rainfall": stored.rainfall, "precipitation_probability": stored.precipitation_probability,
        "wind_speed": stored.wind_speed, "visibility": stored.visibility,
        "weather_condition": stored.weather_condition,
        "weather_risk_score": stored.weather_risk_score,
        "weather_risk_label": stored.weather_risk_label,
        "risk_reason": "last stored observation",
        "is_simulated": stored.is_simulated,
        "source": "CACHED" if not stored.is_simulated else "SIMULATED",
        "observed_at": stored.timestamp,
    }


# --------------------------------------------------------------------------
# System
# --------------------------------------------------------------------------
@router.get("/health")
def health(db: Session = Depends(get_db)):
    db_ok = True
    try:
        db.query(Train).first()
    except Exception:
        db_ok = False
    return {
        "status": "ok" if db_ok else "degraded",
        "database": "connected" if db_ok else "unavailable",
        "data_mode_setting": settings.data_mode,
        "railradar_configured": settings.railradar_configured,
        "weather_configured": settings.weather_configured,
        "poll_interval_seconds": settings.poll_interval_seconds,
        "demo_time_scale": settings.demo_time_scale,
        "api_keys_exposed": False,
    }


# --------------------------------------------------------------------------
# Train listing / search
# --------------------------------------------------------------------------
def _train_card(db: Session, train: Train) -> dict:
    snap = _latest_snapshot(db, train)
    sim = simulation_service.get_or_create_state(db, train)
    mode = refresh_service.effective_mode(db, train)
    return {
        "train_number": train.train_number,
        "train_name": train.train_name,
        "source_code": train.source_code, "source_name": train.source_name,
        "destination_code": train.destination_code, "destination_name": train.destination_name,
        "status": (snap.status if snap else train.status) or "unknown",
        "current_delay_minutes": (snap.current_delay_minutes or 0) if snap else 0,
        "location": snap.current_station_name if snap else None,
        "distance_km": train.scheduled_distance_km,
        "duration_minutes": train.scheduled_duration_minutes,
        "data_mode": mode,
        "live_enabled": bool(getattr(train, "live_enabled", False)),
        "simulated": bool(sim.scenario or sim.injected_delay_minutes),
        "last_updated": snap.timestamp if snap else train.updated_at,
    }


@router.get("/trains")
def list_trains(db: Session = Depends(get_db)):
    trains = db.query(Train).order_by(Train.train_number).all()
    return to_jsonable({"trains": [_train_card(db, t) for t in trains]})


@router.get("/trains/search")
def search_trains(
    q: str | None = Query(default=None, max_length=64),
    source: str | None = Query(default=None, max_length=64),
    destination: str | None = Query(default=None, max_length=64),
    status: str | None = Query(default=None, max_length=32),
    db: Session = Depends(get_db),
):
    query = db.query(Train)
    if q:
        like = f"%{q.strip()}%"
        query = query.filter(
            (Train.train_number.ilike(like))
            | (Train.train_name.ilike(like))
            | (Train.source_name.ilike(like))
            | (Train.source_code.ilike(like))
            | (Train.destination_name.ilike(like))
            | (Train.destination_code.ilike(like))
        )
    if source:
        query = query.filter((Train.source_name.ilike(f"%{source}%")) | (Train.source_code.ilike(f"%{source}%")))
    if destination:
        query = query.filter((Train.destination_name.ilike(f"%{destination}%")) | (Train.destination_code.ilike(f"%{destination}%")))
    trains = query.order_by(Train.train_number).all()
    cards = [_train_card(db, t) for t in trains]
    if status:
        cards = [c for c in cards if c["status"].lower().startswith(status.lower()[:5])]
    return to_jsonable({"trains": cards, "count": len(cards)})


@router.get("/trains/{train_number}")
def train_detail(train_number: str, db: Session = Depends(get_db)):
    train = _train_or_404(db, train_number)
    card = _train_card(db, train)
    card["total_halts"] = train.total_halts
    card["run_days"] = train.run_days
    card["category"] = train.category
    card["next_refresh_at"] = refresh_service.next_refresh_at(db, train)
    return to_jsonable(card)


@router.post("/trains/track")
def track_new_train(body: TrackBody, db: Session = Depends(get_db)):
    """Fetch any train by number from RailRadar (one call) and add it to the
    database. Starts in DEMO mode unless live=True."""
    try:
        train, message = track_service.track_new_train(db, body.train_number, body.live)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except ExternalAPIError as exc:
        raise HTTPException(status_code=502, detail=str(exc))
    card = _train_card(db, train)
    card["message"] = message
    return to_jsonable(card)


@router.post("/trains/{train_number}/live")
def toggle_live_tracking(train_number: str, body: LiveToggleBody, db: Session = Depends(get_db)):
    """Per-train live switch: ON → scheduler refreshes this train from RailRadar
    every poll interval; OFF → train runs the free DEMO simulation."""
    train = _train_or_404(db, train_number)
    message = track_service.set_live_tracking(db, train, body.enabled)
    if body.enabled:
        try:
            result = refresh_service.refresh_train(db, train_number, force=True)
        except ExternalAPIError as exc:
            result = _recalc_current(db, train)
            result["messages"] = [f"Live tracking is ON but the first fetch failed: {exc}"]
    else:
        result = _recalc_current(db, train)
    result["message"] = message
    result["live_enabled"] = bool(train.live_enabled)
    return to_jsonable(result)


@router.get("/trains/{train_number}/route")
def train_route(train_number: str, all: bool = Query(default=False), db: Session = Depends(get_db)):
    train = _train_or_404(db, train_number)
    query = db.query(RoutePoint).filter(RoutePoint.train_id == train.id).order_by(RoutePoint.sequence)
    points = query.all() if all else [p for p in query.all() if p.is_halt]
    return to_jsonable({
        "train_number": train.train_number,
        "route": [
            {
                "sequence": p.sequence, "station_code": p.station_code, "station_name": p.station_name,
                "is_halt": p.is_halt,
                "scheduled_arrival": p.scheduled_arrival, "scheduled_departure": p.scheduled_departure,
                "actual_arrival": p.actual_arrival, "actual_departure": p.actual_departure,
                "delay_arrival": p.delay_arrival, "delay_departure": p.delay_departure,
                "distance_km": p.distance_km, "platform": p.platform,
                "speed_to_next_kmph": p.speed_to_next_kmph,
                "latitude": p.latitude, "longitude": p.longitude,
            }
            for p in points
        ],
    })


@router.get("/trains/{train_number}/state")
def train_state(train_number: str, db: Session = Depends(get_db)):
    train = _train_or_404(db, train_number)
    snap = _latest_snapshot(db, train)
    return to_jsonable({
        "train_number": train.train_number,
        "snapshot": {
            "timestamp": snap.timestamp if snap else None,
            "location": snap.current_station_name if snap else None,
            "current_sequence": snap.current_sequence if snap else None,
            "latitude": snap.latitude if snap else None,
            "longitude": snap.longitude if snap else None,
            "current_delay_minutes": snap.current_delay_minutes if snap else None,
            "current_speed_kmph": snap.current_speed_kmph if snap else None,
            "status": snap.status if snap else None,
            "distance_covered_km": snap.distance_covered_km if snap else None,
            "data_source": snap.data_source if snap else None,
        } if snap else None,
        "next_refresh_at": refresh_service.next_refresh_at(db, train),
        "poll_interval_seconds": settings.poll_interval_seconds,
        "effective_mode": refresh_service.effective_mode(db, train),
    })


@router.get("/trains/{train_number}/weather")
def train_weather(train_number: str, db: Session = Depends(get_db)):
    train = _train_or_404(db, train_number)
    return to_jsonable(_weather_payload(db, train))


@router.get("/trains/{train_number}/prediction")
def train_prediction(train_number: str, db: Session = Depends(get_db)):
    """Serves the latest prediction. GETs NEVER trigger external API calls —
    the backend refresh service alone spends quota."""
    train = _train_or_404(db, train_number)
    snap = _latest_snapshot(db, train)
    state = _scenario_state(db, train)
    allow_live = refresh_service.effective_mode(db, train) == "LIVE"
    weather = get_weather(
        db, train.id,
        *_coords_for(db, train, snap),
        location=snap.current_station_name if snap else None,
        scenario=state["scenario"].get("weather"), allow_live=allow_live,
    )
    result = run_prediction(
        db, train, weather=weather, scenario=state["scenario"],
        injected_delay=state["injected_delay"], snapshot=snap, persist=False,
    )
    result["live_enabled"] = bool(getattr(train, "live_enabled", False))
    result["next_refresh_at"] = refresh_service.next_refresh_at(db, train)
    return to_jsonable(result)


def _coords_for(db: Session, train: Train, snap):
    return refresh_service._current_coords(db, train, snap)


@router.get("/trains/{train_number}/trajectory")
def train_trajectory(train_number: str, db: Session = Depends(get_db)):
    train = _train_or_404(db, train_number)
    snap = _latest_snapshot(db, train)
    state = _scenario_state(db, train)
    allow_live = refresh_service.effective_mode(db, train) == "LIVE"
    weather = get_weather(
        db, train.id, *_coords_for(db, train, snap),
        location=snap.current_station_name if snap else None,
        scenario=state["scenario"].get("weather"), allow_live=allow_live,
    )
    result = run_prediction(
        db, train, weather=weather, scenario=state["scenario"],
        injected_delay=state["injected_delay"], snapshot=snap, persist=False,
    )
    return to_jsonable({"train_number": train.train_number, "trajectory": result["trajectory"]})


@router.get("/trains/{train_number}/history")
def train_history(train_number: str, limit: int = Query(default=20, ge=1, le=100), db: Session = Depends(get_db)):
    train = _train_or_404(db, train_number)
    states = (
        db.query(TrainStateSnapshot)
        .filter(TrainStateSnapshot.train_id == train.id)
        .order_by(TrainStateSnapshot.timestamp.desc())
        .limit(limit)
        .all()
    )
    predictions = (
        db.query(PredictionSnapshot)
        .filter(PredictionSnapshot.train_id == train.id)
        .order_by(PredictionSnapshot.timestamp.desc())
        .limit(limit)
        .all()
    )
    return to_jsonable({
        "train_number": train.train_number,
        "state_snapshots": [
            {"timestamp": s.timestamp, "location": s.current_station_name,
             "delay_minutes": s.current_delay_minutes, "speed_kmph": s.current_speed_kmph,
             "status": s.status, "data_source": s.data_source}
            for s in reversed(states)
        ],
        "predictions": [
            {"timestamp": p.timestamp, "current_delay": p.current_delay,
             "predicted_additional_delay": p.predicted_additional_delay,
             "recovery_minutes": p.recovery_minutes,
             "final_predicted_delay": p.final_predicted_delay,
             "predicted_eta": p.predicted_eta, "confidence": p.confidence,
             "method": p.prediction_mode}
            for p in reversed(predictions)
        ],
    })


@router.get("/trains/{train_number}/events")
def train_events(train_number: str, limit: int = Query(default=25, ge=1, le=100), db: Session = Depends(get_db)):
    train = _train_or_404(db, train_number)
    events = recent_events(db, train.id, limit)
    return to_jsonable({
        "train_number": train.train_number,
        "events": [{"timestamp": e.timestamp, "type": e.event_type, "message": e.message,
                    "simulated": e.is_simulated} for e in events],
    })


# --------------------------------------------------------------------------
# Refresh + simulation controls
# --------------------------------------------------------------------------
@router.post("/trains/{train_number}/refresh")
def refresh(train_number: str, db: Session = Depends(get_db)):
    _train_or_404(db, train_number)
    try:
        result = refresh_service.refresh_train(db, train_number, force=True)
    except KeyError:
        raise HTTPException(status_code=404, detail=f"Train {train_number} not found.")
    return to_jsonable(result)


@router.post("/trains/{train_number}/simulate-delay")
def simulate_delay(train_number: str, body: DelaySimBody, db: Session = Depends(get_db)):
    train = _train_or_404(db, train_number)
    simulation_service.apply_delay(db, train, body.minutes)
    return _post_simulation_result(db, train, f"Simulation event applied: +{round(body.minutes)} min delay")


@router.post("/trains/{train_number}/simulate-weather")
def simulate_weather(train_number: str, body: WeatherSimBody, db: Session = Depends(get_db)):
    train = _train_or_404(db, train_number)
    if body.scenario not in WEATHER_SCENARIOS:
        raise HTTPException(status_code=422, detail=f"scenario must be one of {list(WEATHER_SCENARIOS)}")
    simulation_service.apply_weather(db, train, body.scenario)
    return _post_simulation_result(db, train, f"Simulation event applied: {body.scenario.replace('_', ' ')}")


@router.post("/trains/{train_number}/simulate-recovery")
def simulate_recovery(train_number: str, body: RecoverySimBody, db: Session = Depends(get_db)):
    train = _train_or_404(db, train_number)
    simulation_service.apply_scenario(db, train, {"dwell": "early"})
    return _post_simulation_result(db, train, "Simulation event applied: early departure / dwell recovery")


@router.post("/trains/{train_number}/simulation/reset")
def simulation_reset(train_number: str, db: Session = Depends(get_db)):
    train = _train_or_404(db, train_number)
    simulation_service.reset_simulation(db, train)
    return _post_simulation_result(db, train, "Simulation reset")


@router.post("/trains/{train_number}/simulation/scenario")
def simulation_scenario(train_number: str, body: ScenarioBody, db: Session = Depends(get_db)):
    train = _train_or_404(db, train_number)
    updates = {k: v for k, v in body.model_dump().items() if v}
    simulation_service.apply_scenario(db, train, updates)
    return _post_simulation_result(db, train, f"Simulation event applied: {updates}")


def _recalc_current(db: Session, train: Train) -> dict:
    """Recalculate the prediction from the latest snapshot (no external calls)."""
    snap = _latest_snapshot(db, train)
    sim = simulation_service.get_or_create_state(db, train)
    weather = get_weather(
        db, train.id, *_coords_for(db, train, snap),
        location=snap.current_station_name if snap else None,
        scenario=(sim.scenario or {}).get("weather"), allow_live=False,
    )
    return run_prediction(
        db, train, weather=weather, scenario=dict(sim.scenario or {}),
        injected_delay=sim.injected_delay_minutes, snapshot=snap, persist=True,
    )


def _post_simulation_result(db: Session, train: Train, message: str) -> dict:
    """Recalculate immediately after a simulation change."""
    result = _recalc_current(db, train)
    result["simulation_message"] = message
    result["simulated"] = True
    return to_jsonable(result)
