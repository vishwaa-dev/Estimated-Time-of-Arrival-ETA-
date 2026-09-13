"""Small shim that rebuilds upcoming sections for the trajectory service.

Kept separate to avoid a circular import between prediction_service and
trajectory_service.
"""
from app.config import settings


def route_sections(ctx) -> list[dict]:
    """Rebuild the upcoming halt-to-halt sections with recovery classification
    inputs (mirrors prediction_service._sections_as_dicts)."""
    sections = []
    for i in range(ctx.current_index, len(ctx.halted_points) - 1):
        a, b = ctx.halted_points[i], ctx.halted_points[i + 1]
        if a.scheduled_departure is None or b.scheduled_arrival is None:
            continue
        run = (b.scheduled_arrival - a.scheduled_departure).total_seconds() / 60.0
        if run <= 0:
            continue
        dwell = None
        if b.scheduled_departure is not None:
            dwell = (b.scheduled_departure - b.scheduled_arrival).total_seconds() / 60.0
        sections.append(dict(
            from_code=a.station_code, from_name=a.station_name,
            to_code=b.station_code, to_name=b.station_name,
            distance_km=max(0.0, (b.distance_km or 0.0) - (a.distance_km or 0.0)),
            scheduled_running_minutes=run, scheduled_dwell_minutes=dwell,
        ))
    return sections


def max_recovery() -> float:
    return settings.max_recovery_minutes
