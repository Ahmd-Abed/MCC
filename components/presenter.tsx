"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";

const BEATS = [
  { title: "Run A — Compliant", body: "Sara → New Submission → upload Project.pdf → Ground Floor → Start Smart Review → 97% Approve → switch to Khalid → Approve → certificate + report." },
  { title: "Run B — Revision", body: "Sara → same flow → Level 04 → 6 real findings (archive, gas room, stores) → Khalid → Request Revision with comment." },
  { title: "Close the loop", body: "Sara → open returned case → Submit Revised Design → Level 02 → 93% → Khalid quick-approves from the dashboard row." },
  { title: "Talking points", body: "Findings cite exact MCC clauses · toilets correctly NOT flagged (privacy, Coverage §6) · extraction & coverage colours are genuinely computed from the PDF." },
];

const KEYS = [
  ["⌘K", "Command palette — jump to any submission"],
  ["?", "Toggle these presenter notes"],
  ["Esc", "Close overlays / deselect element"],
  ["Scroll / drag", "Zoom & pan the drawing"],
  ["Double-click", "Quick zoom on the drawing"],
];

export function PresenterOverlay() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key === "?") setOpen((v) => !v);
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!open) return null;
  return (
    <div className="fixed inset-y-0 right-0 z-[85] w-[380px] animate-slide-in-r">
      <div className="hud m-4 flex h-[calc(100%-2rem)] flex-col overflow-hidden !rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-700/50 px-5 py-3.5">
          <div>
            <div className="text-sm font-bold text-white">Presenter Notes</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-500">visible only to you · press ? to hide</div>
          </div>
          <button onClick={() => setOpen(false)} className="text-slate-400 hover:text-white" aria-label="Close">
            <X className="size-5" />
          </button>
        </div>
        <div className="dark-scroll flex-1 space-y-4 overflow-y-auto p-5">
          {BEATS.map((b, i) => (
            <div key={b.title}>
              <div className="flex items-center gap-2 text-[13px] font-bold text-gold-bright">
                <span className="flex size-5 items-center justify-center rounded-full bg-gold/20 text-[10px]">{i + 1}</span>
                {b.title}
              </div>
              <p className="mt-1 pl-7 text-xs leading-5 text-slate-300">{b.body}</p>
            </div>
          ))}
          <div className="border-t border-slate-700/50 pt-4">
            <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">Shortcuts</div>
            <div className="space-y-1.5">
              {KEYS.map(([k, v]) => (
                <div key={k} className="flex items-center gap-3 text-xs text-slate-300">
                  <kbd className="min-w-16 rounded border border-slate-600 px-1.5 py-0.5 text-center text-[10px] font-bold text-gold-bright">{k}</kbd>
                  {v}
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-lg bg-ink-2/80 px-3.5 py-3 text-[11px] leading-5 text-slate-400">
            Safety net: <span className="font-semibold text-slate-200">/demo</span> → Reset demo data (~20 s) ·
            speed <span className="font-semibold text-slate-200">Presentation ≈ 40 s</span> per analysis.
          </div>
        </div>
      </div>
    </div>
  );
}
