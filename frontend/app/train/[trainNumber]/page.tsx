"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import { usePolling } from "@/hooks/usePolling";
import { fmtClock } from "@/lib/format";
import type { PredictionPayload, WeatherPayload, EventItem } from "@/types";
import MetricCards from "@/components/MetricCards";
import DelayTrajectoryChart from "@/components/DelayTrajectoryChart";
import FactorPanel from "@/components/FactorPanel";
import ETATrajectoryTable from "@/components/ETATrajectoryTable";
import RecoveryMap from "@/components/RecoveryMap";
import WeatherPanel from "@/components/WeatherPanel";
import EventTimeline from "@/components/EventTimeline";
import SimulationPanel from "@/components/SimulationPanel";
import PipelineFlow from "@/components/PipelineFlow";
import LiveUpdateIndicator from "@/components/LiveUpdateIndicator";

export default function TrainDashboard() {
  const params = useParams<{ trainNumber: string }>();
  const trainNumber = params.trainNumber;

  const prediction = usePolling(() => api.prediction(trainNumber), 15000);
  const weather = usePolling(() => api.weather(trainNumber), 30000);
  const events = usePolling(() => api.events(trainNumber, 15), 30000);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const act = async (fn: () => Promise<PredictionPayload>, doneMessage?: string) => {
    setBusy(true);
    setActionError(null);
    try {
      const result = await fn();
      setToast(result.simulation_message ?? result.message ?? doneMessage ?? "Prediction recalculated");
      await Promise.all([prediction.refresh(), events.refresh(), weather.refresh()]);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      setTimeout(() => setToast(null), 4000);
    }
  };

  const data = prediction.data;
  const w = weather.data;
  const ev = events.data?.events ?? [];
  const messages = data?.messages ?? [];
  const mode = data?.data_mode ?? "DEMO";
  const simulated = data?.simulated ?? false;
  const liveOn = data?.live_enabled ?? false;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="panel flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Link href="/" className="mt-1 text-slate-500 hover:text-slate-300" aria-label="Back">←</Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-mono text-2xl font-bold text-rail-amber">{trainNumber}</h1>
              <h2 className="text-lg font-semibold text-white">{data?.train_name ?? "Loading…"}</h2>
              <span
                className={`badge border ${
                  simulated
                    ? "border-rail-violet/40 bg-rail-violet/15 text-rail-violet"
                    : mode === "LIVE"
                    ? "border-rail-emerald/40 bg-rail-emerald/15 text-rail-emerald"
                    : "border-rail-amber/40 bg-rail-amber/15 text-rail-amber"
                }`}
              >
                {simulated ? "SIMULATED" : mode === "LIVE" ? "● LIVE DATA" : "DEMO / SIMULATION DATA"}
              </span>
            </div>
            <p className="mt-0.5 text-sm text-slate-400">
              📍 {data?.current_state.location ?? "—"} · {data?.current_state.status ?? "—"}
              {data?.current_state.current_speed_kmph != null && (
                <> · {Math.round(data.current_state.current_speed_kmph)} km/h</>
              )}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex flex-col gap-2">
            <button
              disabled={busy}
              onClick={() => act(() => api.setLive(trainNumber, !liveOn))}
              className={`btn disabled:opacity-40 ${
                liveOn
                  ? "border border-rail-emerald/40 bg-rail-emerald/10 text-rail-emerald hover:bg-rail-emerald/20"
                  : "border border-ink-600 bg-ink-900 text-slate-300 hover:border-rail-emerald/50 hover:text-rail-emerald"
              }`}
              title="Only trains with LIVE ON are refreshed from RailRadar by the scheduler — everything else runs the free DEMO simulation"
            >
              {liveOn ? "● LIVE TRACKING: ON" : "○ LIVE TRACKING: OFF"}
            </button>
            <button
              disabled={busy}
              onClick={() => act(() => api.refresh(trainNumber), "Live check complete")}
              className="btn border border-rail-cyan/40 bg-rail-cyan/10 text-rail-cyan hover:bg-rail-cyan/20 disabled:opacity-40"
              title="Force one live fetch from RailRadar now (spends 1 API call)"
            >
              ⇡ Check live
            </button>
          </div>
          <LiveUpdateIndicator
            updatedAt={data?.last_state_update ?? data?.updated_at ?? null}
            nextRefresh={data?.next_refresh_at ?? null}
            degraded={messages.length > 0}
          />
        </div>
      </div>

      {messages.length > 0 && (
        <div className="panel border-rail-amber/40 bg-rail-amber/5 p-3 text-xs text-rail-amber">
          ⚠ {messages.join(" · ")}
        </div>
      )}
      {prediction.error && (
        <div className="panel border-rail-rose/40 bg-rail-rose/5 p-3 text-xs text-rail-rose">
          Backend unreachable — {prediction.error}. The dashboard will retry automatically.
        </div>
      )}

      {/* Core metrics */}
      {data && <MetricCards data={data} />}

      {/* Pipeline */}
      <PipelineFlow />

      <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
        {/* Delay trajectory chart */}
        {data && (
          <div className="space-y-5">
            <DelayTrajectoryChart trajectory={data.trajectory} />
            <ETATrajectoryTable trajectory={data.trajectory} />
            <RecoveryMap sections={data.recovery_map} summary={data.recovery_summary} />
          </div>
        )}

        {/* Right column */}
        <div className="space-y-5">
          {data && <FactorPanel factors={data.factors} explanation={data.explanation} method={data.prediction.prediction_method} network={data.network_context} />}
          {w && <WeatherPanel weather={w} />}
          <EventTimeline events={ev} />
        </div>
      </div>

      {/* Simulation */}
      <SimulationPanel trainNumber={trainNumber} busy={busy} onAct={act} />

      {busy && <div className="fixed bottom-4 right-4 rounded-lg border border-ink-600 bg-ink-800 px-4 py-2 text-xs text-slate-200 shadow-lg">Recalculating…</div>}
      {toast && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 rounded-lg border border-ink-600 bg-ink-800 px-4 py-2 text-xs font-semibold text-slate-200 shadow-lg">
          ✓ {toast}
        </div>
      )}
      {actionError && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 rounded-lg border border-rail-rose/50 bg-ink-800 px-4 py-2 text-xs text-rail-rose shadow-lg">
          {actionError}
        </div>
      )}
      <p className="pb-2 text-center text-[10px] text-slate-600">
        Frontend polls only this dashboard API (last sync {fmtClock(data?.updated_at)}) —
        external RailRadar/Weather calls happen exclusively inside the backend on its own schedule.
      </p>
    </div>
  );
}
