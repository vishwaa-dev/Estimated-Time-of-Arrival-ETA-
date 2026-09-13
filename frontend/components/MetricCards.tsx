import type { PredictionPayload } from "@/types";
import { fmtTime, fmtDelay } from "@/lib/format";

function Card({
  label, value, sub, accent, wide,
}: { label: string; value: string; sub?: string; accent: string; wide?: boolean }) {
  return (
    <div className={`panel px-4 py-3 ${wide ? "col-span-2 sm:col-span-1" : ""}`}>
      <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{label}</div>
      <div className={`mt-1 text-2xl font-black tabular-nums ${accent}`}>{value}</div>
      {sub && <div className="mt-0.5 text-[11px] text-slate-500">{sub}</div>}
    </div>
  );
}

export default function MetricCards({ data }: { data: PredictionPayload }) {
  const p = data.prediction;
  const c = data.current_state;
  const delayColor =
    p.final_predicted_delay_minutes > 15 ? "text-rail-rose"
    : p.final_predicted_delay_minutes > 5 ? "text-rail-amber"
    : "text-rail-emerald";

  return (
    <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      <Card
        label="Current delay"
        value={fmtDelay(c.current_delay_minutes)}
        sub={`observed · ${c.data_source}`}
        accent={c.current_delay_minutes > 5 ? "text-rail-rose" : c.current_delay_minutes > 0 ? "text-rail-amber" : "text-rail-emerald"}
      />
      <Card
        label="Predicted final delay"
        value={fmtDelay(p.final_predicted_delay_minutes)}
        sub={`${data.primary_reason.toLowerCase()} driving`}
        accent={delayColor}
      />
      <Card
        label="Estimated ETA"
        value={fmtTime(p.predicted_eta)}
        sub={p.scheduled_arrival ? `scheduled ${fmtTime(p.scheduled_arrival)}` : undefined}
        accent="text-white"
        wide
      />
      <Card
        label="ETA range"
        value={`${fmtTime(p.eta_lower_bound)} – ${fmtTime(p.eta_upper_bound)}`}
        sub="estimated interval"
        accent="text-rail-cyan"
      />
      <Card
        label="Confidence"
        value={`${Math.round(p.confidence)}%`}
        sub={p.confidence_label}
        accent="text-rail-violet"
      />
      <Card
        label="Recovery potential"
        value={`${Math.round(data.recovery_summary.applied_recovery_minutes)} min`}
        sub={data.recovery_summary.capped_by ? `capped: ${data.recovery_summary.capped_by}` : "from route slack"}
        accent="text-rail-emerald"
      />
    </section>
  );
}
