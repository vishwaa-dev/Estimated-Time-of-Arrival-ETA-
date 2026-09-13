import type { RecoverySection } from "@/types";

const CLASS_STYLES: Record<string, { bar: string; text: string; dot: string }> = {
  HIGH: { bar: "from-rail-emerald/70 to-rail-emerald/30", text: "text-rail-emerald", dot: "bg-rail-emerald" },
  MEDIUM: { bar: "from-rail-amber/70 to-rail-amber/30", text: "text-rail-amber", dot: "bg-rail-amber" },
  LOW: { bar: "from-rail-rose/70 to-rail-rose/30", text: "text-rail-rose", dot: "bg-rail-rose" },
};

export default function RecoveryMap({
  sections,
  summary,
}: {
  sections: RecoverySection[];
  summary: { applied_recovery_minutes: number; raw_recoverable_minutes: number; capped_by: string | null };
}) {
  return (
    <section className="panel p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="panel-title">Recovery feasibility map · estimated potential per section</h3>
        <span className="badge border border-rail-emerald/40 bg-rail-emerald/10 text-rail-emerald">
          RECOVERY: ESTIMATED
        </span>
      </div>

      <div className="space-y-3">
        {sections.map((s, i) => {
          const style = CLASS_STYLES[s.classification] ?? CLASS_STYLES.LOW;
          return (
            <div key={i}>
              <div className="flex flex-wrap items-baseline justify-between gap-1 text-xs">
                <span className="font-semibold text-slate-200">
                  {s.from_station_name} <span className="text-rail-cyan">→</span> {s.to_station_name}
                  <span className="ml-2 font-mono text-[10px] text-slate-500">{Math.round(s.distance_km)} km</span>
                </span>
                <span className="text-[11px]">
                  <span className={`font-bold ${style.text}`}>{s.classification}</span>
                  <span className="ml-2 font-mono text-slate-400">
                    {Math.round(s.recovery_potential_minutes * 10) / 10} min recoverable
                  </span>
                </span>
              </div>
              <div className="mt-1 flex h-2.5 gap-1">
                <div className={`h-full rounded-l-full rounded-r-full bg-gradient-to-r ${style.bar}`} style={{ width: "70%" }} />
                <div className="h-full flex-1 rounded-r-full bg-ink-700" />
              </div>
              <p className="mt-1 text-[10px] text-slate-500">
                {s.reason} · scheduled run {Math.round(s.scheduled_running_minutes)} min · slack{" "}
                {Math.round(s.slack_minutes * 10) / 10} min
                {s.dwell_recovery_minutes > 0 && ` · dwell compression ${Math.round(s.dwell_recovery_minutes * 10) / 10} min`}
              </p>
            </div>
          );
        })}
        {!sections.length && (
          <p className="text-xs text-slate-500">No upcoming sections — journey complete or awaiting departure.</p>
        )}
      </div>

      <p className="mt-4 rounded-lg border border-ink-600 bg-ink-900/70 p-2.5 text-[10px] leading-snug text-slate-500">
        Applied recovery in this forecast: <span className="font-bold text-rail-emerald">
        {Math.round(summary.applied_recovery_minutes * 10) / 10} min</span> of an estimated{" "}
        {Math.round(summary.raw_recoverable_minutes * 10) / 10} min available
        {summary.capped_by ? ` — bounded by ${summary.capped_by}.` : "."} Recovery can never exceed the
        current delay or the configured maximum. Section labels are estimates, not proven railway bottlenecks.
      </p>
    </section>
  );
}
