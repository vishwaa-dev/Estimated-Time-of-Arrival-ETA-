"""Pydantic response models (documented API contract, per brief §42)."""
from typing import Any

from pydantic import BaseModel


class FactorModel(BaseModel):
    name: str
    value: str | None = None
    impact_minutes: float | None = None
    direction: str | None = None
    explanation: str | None = None
    simulated: bool = False


class PredictionEnvelope(BaseModel):
    train_number: str
    train_name: str
    current_state: dict[str, Any]
    prediction: dict[str, Any]
    factors: list[FactorModel]
    explanation: str
    recovery_map: list[dict[str, Any]]
    trajectory: list[dict[str, Any]]
    network_context: dict[str, Any]
    data_mode: str
    simulated: bool
    updated_at: str
