"""End-to-end API tests over a seeded DEMO-mode database (no external calls)."""
from fastapi.testclient import TestClient  # noqa: F401 (ensures app import order)


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["database"] == "connected"
    assert body["api_keys_exposed"] is False
    assert "RAILRADAR_API_KEY" not in r.text


def test_train_12637_is_seeded(client):
    r = client.get("/api/trains")
    assert r.status_code == 200
    numbers = [t["train_number"] for t in r.json()["trains"]]
    assert "12637" in numbers
    assert "12168" in numbers


def test_search_by_number_and_name(client):
    r = client.get("/api/trains/search", params={"q": "12637"})
    assert r.status_code == 200
    assert r.json()["count"] >= 1
    assert any(t["train_name"] == "Pandian SF Express" for t in r.json()["trains"])

    r = client.get("/api/trains/search", params={"q": "pandian"})
    assert r.json()["count"] >= 1

    r = client.get("/api/trains/search", params={"source": "Chennai"})
    assert all("Chennai" in (t["source_name"] or "") for t in r.json()["trains"])


def test_route_endpoint(client):
    r = client.get("/api/trains/12637/route")
    assert r.status_code == 200
    route = r.json()["route"]
    assert route[0]["station_code"] == "MS"
    assert route[-1]["station_code"] == "MDU"
    assert all(p["is_halt"] for p in route)  # halts-only by default


def test_prediction_pipeline_contract(client):
    r = client.get("/api/trains/12637/prediction")
    assert r.status_code == 200
    body = r.json()
    assert body["train_number"] == "12637"
    pred = body["prediction"]
    # core formula: final = current + additional - recovery (floored at 0)
    expected = max(0.0, body["current_state"]["current_delay_minutes"]
                   + pred["predicted_additional_delay_minutes"] - pred["recovery_minutes"])
    assert abs(pred["final_predicted_delay_minutes"] - expected) < 0.01
    assert 45 <= pred["confidence"] <= 95
    assert pred["prediction_method"] in ("Rule-Based Prototype", "ML (synthetic training data)")
    assert pred["confidence_label"] == "Estimated confidence"
    assert isinstance(body["factors"], list) and len(body["factors"]) >= 1
    assert body["explanation"]
    assert body["data_mode"] == "DEMO"
    assert body["network_context"]["available"] is False  # honest: no multi-train feed


def test_trajectory_shape(client):
    r = client.get("/api/trains/12637/trajectory")
    assert r.status_code == 200
    traj = r.json()["trajectory"]
    assert len(traj) >= 2
    kinds = {p["kind"] for p in traj}
    assert "predicted" in kinds
    assert all("delay_minutes" in p for p in traj)


def test_recovery_map_present(client):
    r = client.get("/api/trains/12637/prediction")
    body = r.json()
    assert isinstance(body["recovery_map"], list)
    for section in body["recovery_map"]:
        assert section["classification"] in ("HIGH", "MEDIUM", "LOW")
        assert section["recovery_potential_minutes"] >= 0


def test_weather_endpoint_never_crashes(client):
    r = client.get("/api/trains/12637/weather")
    assert r.status_code == 200
    body = r.json()
    assert 0 <= body["weather_risk_score"] <= 100


def test_simulation_delay_changes_prediction(client):
    before = client.get("/api/trains/12637/prediction").json()
    r = client.post("/api/trains/12637/simulate-delay", json={"minutes": 10})
    assert r.status_code == 200
    after = r.json()
    assert after["simulation_message"].startswith("Simulation event applied")
    assert after["simulated"] is True
    assert after["current_state"]["current_delay_minutes"] == \
        before["current_state"]["current_delay_minutes"] + 10

    # factors carry the simulated flag
    assert any(f.get("simulated") for f in after["factors"])

    # reset back
    r = client.post("/api/trains/12637/simulation/reset")
    assert r.status_code == 200
    reset = client.get("/api/trains/12637/prediction").json()
    assert reset["current_state"]["current_delay_minutes"] == \
        before["current_state"]["current_delay_minutes"]


def test_simulation_weather_marks_simulated(client):
    r = client.post("/api/trains/12637/simulate-weather", json={"scenario": "heavy_rain"})
    assert r.status_code == 200
    body = r.json()
    assert body["simulated"] is True
    weather_factor = [f for f in body["factors"] if f["name"] == "Weather"]
    assert weather_factor and weather_factor[0]["simulated"] is True
    r = client.get("/api/trains/12637/weather")
    assert r.json()["is_simulated"] is True
    client.post("/api/trains/12637/simulation/reset")


def test_simulation_scenario_and_recovery(client):
    r = client.post("/api/trains/12637/simulation/scenario",
                    json={"network": "high", "speed": "reduced", "track": "restricted"})
    assert r.status_code == 200
    body = r.json()
    names = {f["name"] for f in body["factors"]}
    assert "Network congestion" in names
    client.post("/api/trains/12637/simulation/reset")

    r = client.post("/api/trains/12637/simulate-recovery", json={"minutes": 3})
    assert r.status_code == 200
    client.post("/api/trains/12637/simulation/reset")


def test_invalid_scenario_rejected(client):
    r = client.post("/api/trains/12637/simulate-weather", json={"scenario": "volcano"})
    assert r.status_code == 422


def test_unknown_train_404(client):
    assert client.get("/api/trains/00000/prediction").status_code == 404
    assert client.get("/api/trains/00000/route").status_code == 404


def test_history_and_events_retained(client):
    client.post("/api/trains/12637/simulate-delay", json={"minutes": 5})
    client.post("/api/trains/12637/simulation/reset")
    client.post("/api/trains/12637/refresh")

    r = client.get("/api/trains/12637/history")
    assert r.status_code == 200
    assert len(r.json()["state_snapshots"]) >= 1
    assert len(r.json()["predictions"]) >= 1

    r = client.get("/api/trains/12637/events")
    assert r.status_code == 200
    messages = " ".join(e["message"] for e in r.json()["events"])
    assert "SIMULATED" in messages


def test_refresh_endpoint_works_in_demo(client):
    r = client.post("/api/trains/12637/refresh")
    assert r.status_code == 200
    body = r.json()
    assert "prediction" in body
    assert "messages" in body
