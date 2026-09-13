"use client";

import { api } from "@/lib/api";
import type { PredictionPayload } from "@/types";

function Group({
  title, options, onPick, disabled,
}: {
  title: string;
  options: { label: string; value: string | number; style?: string; action: () => Promise<PredictionPayload> }[];
  onPick: (action: () => Promise<PredictionPayload>) => void;
  disabled: boolean;
}) {
  return (
    <div>
      <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">{title}</div>
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt) => (
          <button
            key={String(opt.value)}
            disabled={disabled}
            onClick={() => onPick(opt.action)}
            className={`btn disabled:opacity-40 ${opt.style ??
              "border border-ink-600 bg-ink-900 text-slate-300 hover:border-rail-cyan/50 hover:text-rail-cyan"}`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const DANGER = "border border-rail-rose/40 bg-rail-rose/10 text-rail-rose hover:bg-rail-rose/20";
const VIOLET = "border border-rail-violet/40 bg-rail-violet/10 text-rail-violet hover:bg-rail-violet/20";
const CYAN = "border border-rail-cyan/40 bg-rail-cyan/10 text-rail-cyan hover:bg-rail-cyan/20";

export default function SimulationPanel({
  trainNumber, busy, onAct,
}: {
  trainNumber: string;
  busy: boolean;
  onAct: (fn: () => Promise<PredictionPayload>, done?: string) => void;
}) {
  const delay = (m: number) => () => api.simulateDelay(trainNumber, m);
  const weather = (s: string) => () => api.simulateWeather(trainNumber, s);
  const scenario = (u: Record<string, string>) => () => api.applyScenario(trainNumber, u);

  return (
    <section className="panel p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="panel-title">Simulation panel · DEMO controls</h3>
          <p className="mt-0.5 text-[10px] text-slate-500">
            Apply operational scenarios and watch the prediction, recovery and trajectory
            recalculate instantly. Every effect is labelled SIMULATED — never real railway data.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="badge border border-rail-violet/40 bg-rail-violet/10 text-rail-violet">HACKATHON DEMO MODE</span>
          <button
            disabled={busy}
            onClick={() => onAct(() => api.resetSimulation(trainNumber), "Simulation reset to baseline")}
            className="btn border border-ink-600 bg-ink-900 text-slate-300 hover:border-rail-rose/50 hover:text-rail-rose disabled:opacity-40"
          >
            ↺ Reset simulation
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <Group
          title="Inject delay"
          disabled={busy}
          onPick={onAct}
          options={[
            { label: "+5 min", value: 5, style: CYAN, action: delay(5) },
            { label: "+10 min", value: 10, style: CYAN, action: delay(10) },
            { label: "+15 min", value: 15, style: CYAN, action: delay(15) },
            { label: "+20 min", value: 20, style: CYAN, action: delay(20) },
          ]}
        />
        <Group
          title="Weather"
          disabled={busy}
          onPick={onAct}
          options={[
            { label: "Normal", value: "normal", action: weather("normal") },
            { label: "Light Rain", value: "light_rain", action: weather("light_rain") },
            { label: "Heavy Rain", value: "heavy_rain", style: "border border-rail-amber/40 bg-rail-amber/10 text-rail-amber hover:bg-rail-amber/20", action: weather("heavy_rain") },
            { label: "Severe ⛈", value: "severe", style: DANGER, action: weather("severe") },
          ]}
        />
        <Group
          title="Speed"
          disabled={busy}
          onPick={onAct}
          options={[
            { label: "Normal", value: "normal", action: scenario({ speed: "normal" }) },
            { label: "Reduced", value: "reduced", action: scenario({ speed: "reduced" }) },
            { label: "Very Low", value: "very_low", style: DANGER, action: scenario({ speed: "very_low" }) },
          ]}
        />
        <Group
          title="Dwell / stops"
          disabled={busy}
          onPick={onAct}
          options={[
            { label: "Normal", value: "normal", action: scenario({ dwell: "normal" }) },
            { label: "Extended stop", value: "extended", action: scenario({ dwell: "extended" }) },
            { label: "Early dep. ⚡", value: "early", style: VIOLET, action: () => api.simulateRecovery(trainNumber) },
          ]}
        />
        <Group
          title="Network congestion"
          disabled={busy}
          onPick={onAct}
          options={[
            { label: "Normal", value: "normal", action: scenario({ network: "normal" }) },
            { label: "Moderate", value: "moderate", action: scenario({ network: "moderate" }) },
            { label: "High", value: "high", style: DANGER, action: scenario({ network: "high" }) },
          ]}
        />
        <Group
          title="Signal"
          disabled={busy}
          onPick={onAct}
          options={[
            { label: "Normal", value: "normal", action: scenario({ signal: "normal" }) },
            { label: "Minor delay", value: "minor", style: DANGER, action: scenario({ signal: "minor" }) },
          ]}
        />
        <Group
          title="Track availability"
          disabled={busy}
          onPick={onAct}
          options={[
            { label: "Available", value: "available", action: scenario({ track: "available" }) },
            { label: "Restricted", value: "restricted", style: DANGER, action: scenario({ track: "restricted" }) },
          ]}
        />
        <div className="rounded-lg border border-ink-600 bg-ink-900/70 p-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Live refresh</div>
          <p className="mt-1 text-[10px] leading-snug text-slate-500">
            The backend re-fetches real state and re-forecasts every ~5 minutes
            (configurable via <span className="font-mono text-slate-400">POLL_INTERVAL_SECONDS</span>).
            The dashboard polls only the backend — never RailRadar.
          </p>
        </div>
      </div>
    </section>
  );
}
