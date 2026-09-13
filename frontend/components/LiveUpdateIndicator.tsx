"use client";

import { fmtAgo, countdown } from "@/lib/format";

export default function LiveUpdateIndicator({
  updatedAt, nextRefresh, degraded,
}: { updatedAt: string | null; nextRefresh: string | null; degraded: boolean }) {
  return (
    <div className="rounded-lg border border-ink-600 bg-ink-900/80 px-4 py-2.5 text-right text-[11px] leading-relaxed">
      <div className="flex items-center justify-end gap-1.5">
        <span className={`h-2 w-2 rounded-full ${degraded ? "bg-rail-amber" : "bg-rail-emerald animate-pulse"}`} />
        <span className="font-bold text-slate-200">{degraded ? "Degraded" : "Monitoring"}</span>
      </div>
      <div className="text-slate-500">Last updated: <span className="text-slate-300">{fmtAgo(updatedAt)}</span></div>
      <div className="text-slate-500">Next refresh: <span className="text-rail-cyan">{countdown(nextRefresh)}</span></div>
      {degraded && (
        <div className="mt-1 max-w-[220px] text-[10px] text-rail-amber">
          External data temporarily unavailable — showing last valid prediction.
        </div>
      )}
    </div>
  );
}
