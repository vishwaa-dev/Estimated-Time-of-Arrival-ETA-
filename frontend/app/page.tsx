"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { usePolling } from "@/hooks/usePolling";
import { fmtAgo, fmtDelay } from "@/lib/format";
import type { TrainCard } from "@/types";

function ModeBadge({ mode, simulated }: { mode: string; simulated: boolean }) {
  if (simulated) return <span className="badge bg-rail-violet/15 text-rail-violet border border-rail-violet/30">SIMULATED</span>;
  if (mode === "LIVE") return <span className="badge bg-rail-emerald/15 text-rail-emerald border border-rail-emerald/30">LIVE DATA</span>;
  return <span className="badge bg-rail-amber/15 text-rail-amber border border-rail-amber/30">DEMO / SIMULATION</span>;
}

function StatusDot({ status }: { status: string }) {
  const running = status === "running";
  return (
    <span className="inline-flex items-center gap-1.5 text-xs capitalize">
      <span className={`h-2 w-2 rounded-full ${running ? "bg-rail-emerald animate-pulse" : status === "not-started" ? "bg-slate-500" : "bg-rail-amber"}`} />
      {status.replace("-", " ")}
    </span>
  );
}

export default function HomePage() {
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("");
  const [destination, setDestination] = useState("");
  const [status, setStatus] = useState("");
  const [newTrainNumber, setNewTrainNumber] = useState("");
  const [newTrainLive, setNewTrainLive] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addMessage, setAddMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const { data, error, loading, refresh } = usePolling(async () => {
    const hasFilter = query || source || destination || status;
    if (!hasFilter) {
      const all = await api.listTrains();
      return all.trains;
    }
    const res = await api.searchTrains({ q: query || undefined, source: source || undefined, destination: destination || undefined, status: status || undefined });
    return res.trains;
  }, 20000);

  const trains = useMemo(() => data ?? [], [data]);

  const addTrain = async () => {
    if (!newTrainNumber.trim()) return;
    setAdding(true);
    setAddMessage(null);
    try {
      const card = await api.trackTrain(newTrainNumber.trim(), newTrainLive);
      setAddMessage({ ok: true, text: card.message ?? `Train ${card.train_number} added.` });
      setNewTrainNumber("");
      await refresh();
    } catch (err) {
      setAddMessage({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Hero */}
      <section className="panel relative overflow-hidden px-6 py-10 sm:px-10">
        <div className="absolute inset-0 bg-gradient-to-r from-rail-cyan/5 via-transparent to-rail-amber/5" />
        <div className="relative max-w-3xl">
          <p className="mb-3 inline-block rounded-full border border-rail-cyan/30 bg-rail-cyan/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-rail-cyan">
            SIH26028 · Dynamic Forecast of Expected Time of Arrival
          </p>
          <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
            Don&apos;t just predict arrival.
            <br />
            <span className="bg-gradient-to-r from-rail-cyan to-rail-amber bg-clip-text text-transparent">
              Forecast the journey of the delay.
            </span>
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-400">
            RailCast AI continuously evaluates the live train state, weather, running
            behaviour, dwell performance and route slack to forecast how a delay will
            propagate — and how much of it the train can recover — station by station.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
            <span className="rounded border border-ink-600 px-2 py-1">Current State + Speed + Previous Delay</span>
            <span>→</span>
            <span className="rounded border border-ink-600 px-2 py-1">Prediction</span>
            <span>→</span>
            <span className="rounded border border-ink-600 px-2 py-1">Recovery</span>
            <span>→</span>
            <span className="rounded border border-ink-600 px-2 py-1">Delay Trajectory</span>
            <span>→</span>
            <span className="rounded border border-ink-600 px-2 py-1">Continuous Re-forecast</span>
          </div>
        </div>
      </section>

      {/* Add any train by number */}
      <section className="panel p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="panel-title">Track a new train · fetched once from RailRadar, stored in PostgreSQL</h2>
          <span className="text-[10px] text-slate-500">new trains start in DEMO — switch LIVE per train to spend quota</span>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            value={newTrainNumber}
            onChange={(e) => setNewTrainNumber(e.target.value.replace(/\D/g, "").slice(0, 5))}
            onKeyDown={(e) => e.key === "Enter" && addTrain()}
            placeholder="Enter train number — e.g. 12951"
            className="flex-1 rounded-lg border border-ink-600 bg-ink-900 px-4 py-2.5 font-mono text-sm text-white placeholder-slate-500 outline-none focus:border-rail-cyan/60"
          />
          <label className="flex cursor-pointer select-none items-center gap-2 rounded-lg border border-ink-600 bg-ink-900 px-3 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={newTrainLive}
              onChange={(e) => setNewTrainLive(e.target.checked)}
              className="accent-rail-emerald"
            />
            Enable LIVE immediately
          </label>
          <button
            onClick={addTrain}
            disabled={adding || !newTrainNumber.trim()}
            className="btn bg-rail-amber/15 text-rail-amber ring-1 ring-inset ring-rail-amber/40 hover:bg-rail-amber/25 disabled:opacity-40"
          >
            {adding ? "Fetching…" : "＋ Track this train"}
          </button>
        </div>
        {addMessage && (
          <p className={`mt-2 text-xs ${addMessage.ok ? "text-rail-emerald" : "text-rail-rose"}`}>
            {addMessage.ok ? "✓ " : "⚠ "}{addMessage.text}
          </p>
        )}
      </section>

      {/* Search */}
      <section className="panel p-5">
        <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr_1fr]">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by train number or name — try 12637"
            className="rounded-lg border border-ink-600 bg-ink-900 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-rail-cyan/60"
          />
          <input
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="Departure / source"
            className="rounded-lg border border-ink-600 bg-ink-900 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-rail-cyan/60"
          />
          <input
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            placeholder="Destination"
            className="rounded-lg border border-ink-600 bg-ink-900 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-rail-cyan/60"
          />
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-lg border border-ink-600 bg-ink-900 px-4 py-2.5 text-sm text-white outline-none focus:border-rail-cyan/60"
          >
            <option value="">Any status</option>
            <option value="running">Running</option>
            <option value="not-started">Not started</option>
          </select>
        </div>
      </section>

      {/* Results */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="panel-title">Tracked trains {query ? `matching “${query}”` : ""}</h2>
          <span className="text-xs text-slate-500">{trains.length} train(s) · served from PostgreSQL</span>
        </div>

        {error && (
          <div className="panel border-rail-rose/40 bg-rail-rose/5 p-4 text-sm text-rail-rose">
            Backend unreachable — {error}. Is the FastAPI server running on port 8000?
          </div>
        )}
        {loading && !trains.length && (
          <div className="panel p-8 text-center text-sm text-slate-500">Loading trains…</div>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          {trains.map((t) => (
            <TrainCardView key={t.train_number} train={t} onChanged={refresh} />
          ))}
        </div>
      </section>
    </div>
  );
}

function TrainCardView({ train, onChanged }: { train: TrainCard; onChanged: () => void }) {
  const [live, setLive] = useState(train.live_enabled);
  const [busy, setBusy] = useState(false);

  const toggleLive = async () => {
    setBusy(true);
    try {
      await api.setLive(train.train_number, !live);
      setLive(!live);
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel group p-5 transition-transform hover:-translate-y-0.5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-xl font-bold text-rail-amber">{train.train_number}</span>
            <span className="text-base font-semibold text-white">{train.train_name}</span>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            {train.source_name} <span className="text-rail-cyan">→</span> {train.destination_name}
          </p>
        </div>
        <ModeBadge mode={train.data_mode} simulated={train.simulated} />
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3 text-center">
        <div className="rounded-lg border border-ink-600/70 bg-ink-900/60 px-2 py-2">
          <div className="text-[10px] uppercase tracking-wider text-slate-500">Current delay</div>
          <div className={`text-lg font-bold ${train.current_delay_minutes > 5 ? "text-rail-rose" : train.current_delay_minutes > 0 ? "text-rail-amber" : "text-rail-emerald"}`}>
            {fmtDelay(train.current_delay_minutes)}
          </div>
        </div>
        <div className="rounded-lg border border-ink-600/70 bg-ink-900/60 px-2 py-2">
          <div className="text-[10px] uppercase tracking-wider text-slate-500">Status</div>
          <div className="mt-1.5 flex justify-center"><StatusDot status={train.status} /></div>
        </div>
        <div className="rounded-lg border border-ink-600/70 bg-ink-900/60 px-2 py-2">
          <div className="text-[10px] uppercase tracking-wider text-slate-500">Updated</div>
          <div className="mt-1.5 text-xs text-slate-300">{fmtAgo(train.last_updated)}</div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <p className="truncate text-xs text-slate-500">📍 {train.location ?? "Position pending"}</p>
        <button
          onClick={toggleLive}
          disabled={busy}
          title={live ? "Pause live tracking — train returns to free DEMO simulation" : "Track this train with LIVE RailRadar data (uses API quota)"}
          className={`btn shrink-0 disabled:opacity-40 ${
            live
              ? "border border-rail-emerald/40 bg-rail-emerald/10 text-rail-emerald hover:bg-rail-emerald/20"
              : "border border-ink-600 bg-ink-900 text-slate-400 hover:border-rail-emerald/50 hover:text-rail-emerald"
          }`}
        >
          {live ? "● LIVE ON" : "○ GO LIVE"}
        </button>
      </div>

      <Link
        href={`/train/${train.train_number}`}
        className="btn mt-4 w-full bg-rail-cyan/15 text-rail-cyan ring-1 ring-inset ring-rail-cyan/40 hover:bg-rail-cyan/25"
      >
        View Intelligence →
      </Link>
    </div>
  );
}

