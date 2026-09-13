"""Per-train live-tracking control + adding new trains by number.

The user explicitly selects WHICH trains consume RailRadar quota:
  - POST /api/trains/track                → fetch once, seed into DB (DEMO by default)
  - POST /api/trains/{n}/live {enabled}   → switch live tracking on/off per train

Only trains with live_enabled=True are refreshed by the background scheduler
(DATA_MODE=AUTO); everything else runs the free DEMO simulation.
"""
import re

from sqlalchemy.orm import Session

from app.config import settings
from app.models import Train, TrainStateSnapshot
from app.services import seed_service, simulation_service
from app.services.event_service import add_event
from app.services.parser import parse_train_payload
from app.services.railradar_service import ExternalAPIError, fetch_train_live

_TRAIN_NUMBER_RE = re.compile(r"^\d{4,5}$")


def validate_train_number(train_number: str) -> str:
    number = (train_number or "").strip()
    if not _TRAIN_NUMBER_RE.match(number):
        raise ValueError("Train number must be 4-5 digits, e.g. 12951.")
    return number


def track_new_train(db: Session, train_number: str, live: bool) -> tuple[Train, str]:
    """Fetch a train from RailRadar once and seed it into the database.

    New trains start in DEMO mode unless `live=True` is requested explicitly.
    Raises ValueError for bad input and ExternalAPIError for API failures.
    """
    number = validate_train_number(train_number)
    if not settings.railradar_configured:
        raise ValueError("RailRadar API key is not configured — cannot fetch new trains.")

    train = db.query(Train).filter(Train.train_number == number).first()
    if train is not None:
        train.live_enabled = live
        db.commit()
        message = f"Train {number} is already tracked — live tracking {'enabled' if live else 'off'}."
        return train, message

    fetch = fetch_train_live(db, number, force=True)  # one RailRadar call
    parsed = parse_train_payload(fetch.payload)
    train = seed_service._seed_one(db, fetch.payload, f"RailRadar live fetch ({number})")
    if train is None:
        raise ExternalAPIError("RailRadar returned an unrecognised payload for this train number.")
    train.live_enabled = live
    db.commit()
    mode_note = "LIVE tracking enabled" if live else "added in DEMO mode (toggle live when needed)"
    message = f"Train {number} — {train.train_name} added ({mode_note})."
    add_event(db, train.id, "system", message)
    db.commit()
    return train, message


def set_live_tracking(db: Session, train: Train, enabled: bool) -> str:
    """Flip the per-train live switch. The caller handles immediate recalculation."""
    train.live_enabled = enabled
    if enabled:
        message = (
            f"Live tracking ENABLED for {train.train_number} — refreshing from RailRadar "
            f"every {settings.poll_interval_seconds}s."
        )
    else:
        message = f"Live tracking PAUSED for {train.train_number} — train returns to the DEMO simulation (zero API calls)."
    add_event(db, train.id, "system", message)
    db.commit()
    return message


def scheduler_interval_for(db: Session, train: Train) -> int:
    """Polling cadence for a live-enabled train. Trains that are not actively
    running (not-started / reached) are checked 3x slower to protect quota."""
    interval = settings.poll_interval_seconds
    latest = (
        db.query(TrainStateSnapshot)
        .filter(TrainStateSnapshot.train_id == train.id)
        .order_by(TrainStateSnapshot.timestamp.desc())
        .first()
    )
    if latest is not None and latest.status in ("not-started", "reached", "unknown"):
        interval *= 3
    return interval


def effective_mode(db: Session, train: Train) -> str:
    return simulation_service._train_mode(db, train)
