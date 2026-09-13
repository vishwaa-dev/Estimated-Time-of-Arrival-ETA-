import type { EventItem } from "@/types";
import { fmtClock } from "@/lib/format";

const TYPE_STYLES: Record<string, { icon: string; color: string }> = {
  arrival: { icon: "🚉", color: "bg-rail-cyan" },
  departure: { icon: "🚆", color: "bg-rail-cyan" },
  prediction: { icon: "🧮", color: "bg-rail-violet" },
  weather: { icon: "🌦️", color: "bg-rail-amber" },
  simulation: { icon: "🧪", color: "bg-rail-violet" },
  system: { icon: "⚙️", color: "bg-slate-500" },
};

export default function EventTimeline({ events }: { events: EventItem[] }) {
  return (
    <section className="panel p-5">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="panel-title">Event timeline</h3>
        <span className="text-[10px] text-slate-500">{events.length} recent</span>
      </div>
      <div className="max-h-80 space-y-0 overflow-y-auto pr-1">
        {events.map((e, i) => {
          const style = TYPE_STYLES[e.type] ?? TYPE_STYLES.system;
          return (
            <div key={i} className="relative flex gap-3 pb-4 last:pb-0">
              {i < events.length - 1 && (
                <div className="absolute left-[7px] top-5 h-full w-px bg-ink-700" />
              )}
              <div className={`mt-1 h-[15px] w-[15px] shrink-0 rounded-full border border-ink-600 bg-ink-850 ${style.color} flex items-center justify-center text-[8px]`}>
                {style.icon}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="font-mono text-[11px] text-slate-400">{fmtClock(e.timestamp)}</span>
                  {e.simulated && (
                    <span className="badge border border-rail-violet/40 bg-rail-violet/10 text-rail-violet">SIM</span>
                  )}
                </div>
                <p className="text-xs leading-snug text-slate-300">{e.message}</p>
              </div>
            </div>
          );
        })}
        {!events.length && <p className="text-xs text-slate-500">No events yet — waiting for the first refresh cycle.</p>}
      </div>
    </section>
  );
}
