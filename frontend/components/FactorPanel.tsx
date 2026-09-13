import type { PredictionFactor } from "@/types";
import { fmtSigned } from "@/lib/format";

export default function FactorPanel({
  factors, explanation, method, network,
}: {
  factors: PredictionFactor[];
  explanation: string;
  method: string;
  network: { available: boolean; simulated: boolean; note?: string };
}) {
  const maxImpact = Math.max(1, ...factors.map((f) => Math.abs(f.impact_minutes ?? 0)));

  return (
    <section className="panel p-5">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="panel-title">Why this prediction?</h3>
        <span className="badge border border-ink-600 bg-ink-900 text-slate-400">
          {method.startsWith("ML") ? "🤖 MODEL" : "⚙ RULE-BASED"} · {method}
        </span>
      </div>

      <div className="space-y-3">
        {factors.map((f) => {
          const impact = f.impact_minutes ?? 0;
          const width = Math.max(6, (Math.abs(impact) / maxImpact) * 100);
          const isRecovery = f.direction === "recovery";
          const barColor = isRecovery
            ? "bg-rail-emerald/80"
            : impact > 8 ? "bg-rail-rose/80"
            : impact > 3 ? "bg-rail-amber/80"
            : "bg-slate-500/80";
          return (
            <div key={f.name}>
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-200">
                  {f.name}
                  {f.simulated && <span className="ml-1.5 badge border border-rail-violet/40 bg-rail-violet/10 text-rail-violet">SIM</span>}
                </span>
                <span className="font-mono text-[11px] text-slate-400">
                  {f.value} · <span className={isRecovery ? "text-rail-emerald" : "text-slate-300"}>{fmtSigned(impact)} min</span>
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink-700">
                <div
                  className={`h-full rounded-full ${barColor}`}
                  style={{ width: `${width}%`, marginLeft: isRecovery ? 0 : `${100 - width}%` }}
                />
              </div>
              {f.explanation && <p className="mt-1 text-[10px] leading-snug text-slate-500">{f.explanation}</p>}
            </div>
          );
        })}
      </div>

      <div className="mt-4 rounded-lg border border-rail-cyan/25 bg-rail-cyan/5 p-3">
        <div className="text-[10px] font-bold uppercase tracking-wider text-rail-cyan">Explanation</div>
        <p className="mt-1 text-xs leading-relaxed text-slate-300">{explanation}</p>
      </div>

      <div className="mt-3 rounded-lg border border-ink-600 bg-ink-900/70 p-3">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Network context</span>
          {network.available ? (
            <span className="badge border border-rail-violet/40 bg-rail-violet/10 text-rail-violet">SIMULATED</span>
          ) : (
            <span className="badge border border-ink-600 bg-ink-900 text-slate-500">UNAVAILABLE</span>
          )}
        </div>
        <p className="mt-1 text-[10px] leading-snug text-slate-500">
          {network.available
            ? `Simulated congestion score ${Math.round((network.estimated_congestion_score ?? 0) * 100)}% — ${network.note}`
            : network.note}
        </p>
      </div>
    </section>
  );
}
