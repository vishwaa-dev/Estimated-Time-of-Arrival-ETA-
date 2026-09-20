import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "RailCast AI — Dynamic ETA Intelligence",
  description:
    "Don't just predict arrival. Forecast the journey of the delay. An explainable, continuously re-calculated ETA intelligence layer for coaching trains.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="border-b border-ink-800 bg-ink-950 sticky top-0 z-40">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
            <Link href="/" className="flex items-center">
              <span>
                <span className="block text-sm font-bold tracking-wide text-white">
                  RailCast AI
                </span>
                <span className="block text-[10px] uppercase tracking-[0.18em] text-slate-400">
                  Dynamic Delay Trajectory &amp; ETA Intelligence
                </span>
              </span>
            </Link>
            <nav className="text-xs text-slate-400">
              <span className="hidden sm:inline">
                Train ETA Forecasting
              </span>
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
        <footer className="border-t border-ink-700/60 py-4 text-center text-[11px] text-slate-500">
          RailCast AI prototype · Not a railway control system · Real, simulated and
          estimated data are labelled throughout
        </footer>
      </body>
    </html>
  );
}
