export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000";

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, { cache: "no-store" });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `${res.status} ${res.statusText}`);
  }
  return res.json() as Promise<T>;
}

async function post<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  if (!res.ok) {
    const payload = await res.json().catch(() => ({}));
    throw new Error(payload.detail || `${res.status} ${res.statusText}`);
  }
  return res.json() as Promise<T>;
}

import type {
  EventItem,
  PredictionPayload,
  RoutePointItem,
  TrainCard,
  WeatherPayload,
} from "@/types";

export const api = {
  health: () =>
    get<{
      status: string;
      database: string;
      data_mode_setting: string;
      railradar_configured: boolean;
      weather_configured: boolean;
      poll_interval_seconds: number;
    }>("/api/health"),

  listTrains: () => get<{ trains: TrainCard[] }>("/api/trains"),
  searchTrains: (params: { q?: string; source?: string; destination?: string; status?: string }) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set("q", params.q);
    if (params.source) qs.set("source", params.source);
    if (params.destination) qs.set("destination", params.destination);
    if (params.status) qs.set("status", params.status);
    return get<{ trains: TrainCard[]; count: number }>(`/api/trains/search?${qs.toString()}`);
  },

  trainDetail: (n: string) => get<TrainCard>(`/api/trains/${n}`),
  route: (n: string) => get<{ train_number: string; route: RoutePointItem[] }>(`/api/trains/${n}/route`),
  prediction: (n: string) => get<PredictionPayload>(`/api/trains/${n}/prediction`),
  weather: (n: string) => get<WeatherPayload>(`/api/trains/${n}/weather`),
  events: (n: string, limit = 20) =>
    get<{ train_number: string; events: EventItem[] }>(`/api/trains/${n}/events?limit=${limit}`),

  refresh: (n: string) => post<PredictionPayload>(`/api/trains/${n}/refresh`),
  trackTrain: (trainNumber: string, live: boolean) =>
    post<TrainCard>(`/api/trains/track`, { train_number: trainNumber, live }),
  setLive: (n: string, enabled: boolean) =>
    post<PredictionPayload>(`/api/trains/${n}/live`, { enabled }),
  simulateDelay: (n: string, minutes: number) =>
    post<PredictionPayload>(`/api/trains/${n}/simulate-delay`, { minutes }),
  simulateWeather: (n: string, scenario: string) =>
    post<PredictionPayload>(`/api/trains/${n}/simulate-weather`, { scenario }),
  simulateRecovery: (n: string) =>
    post<PredictionPayload>(`/api/trains/${n}/simulate-recovery`, { minutes: 3 }),
  applyScenario: (n: string, updates: Record<string, string>) =>
    post<PredictionPayload>(`/api/trains/${n}/simulation/scenario`, updates),
  resetSimulation: (n: string) =>
    post<PredictionPayload>(`/api/trains/${n}/simulation/reset`),
};
