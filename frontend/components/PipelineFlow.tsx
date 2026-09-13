const STEPS = [
  { icon: "📡", label: "Current State", sub: "delay · speed · position" },
  { icon: "🧮", label: "Prediction", sub: "multi-factor estimator" },
  { icon: "⚡", label: "Recovery", sub: "slack + dwell compression" },
  { icon: "📉", label: "Delay Trajectory", sub: "station by station" },
  { icon: "🔁", label: "Re-forecast", sub: "every refresh cycle" },
];

export default function PipelineFlow() {
  return (
    <section className="panel overflow-x-auto px-5 py-4">
      <div className="flex min-w-[640px] items-center justify-between gap-2">
        {STEPS.map((step, i) => (
          <div key={step.label} className="flex flex-1 items-center gap-2">
            <div className="flex flex-col items-center text-center">
              <span className="text-lg">{step.icon}</span>
              <span className="mt-1 whitespace-nowrap text-[11px] font-bold text-slate-200">{step.label}</span>
              <span className="whitespace-nowrap text-[10px] text-slate-500">{step.sub}</span>
            </div>
            {i < STEPS.length - 1 && (
              <div className="mb-4 h-px flex-1 bg-gradient-to-r from-rail-cyan/60 to-rail-amber/40" />
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
