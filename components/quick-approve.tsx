"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { BadgeCheck, Check, Loader2 } from "lucide-react";
import { decideAction } from "@/app/actions";

/**
 * One-click approval from the review queue. The confirmation renders as a
 * floating popover anchored to the button — never inline in the table row —
 * so the grid's column widths and text layout are never disturbed.
 */
export function QuickApprove({ submissionId, refNo }: { submissionId: string; refNo: string }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative inline-block">
      <button
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 transition hover:bg-emerald-100"
      >
        <BadgeCheck className="size-3" /> Approve
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-72 animate-pop rounded-xl border border-line bg-white p-4 text-left shadow-2xl">
          <div className="text-[13px] font-bold text-ink">Approve this application?</div>
          <div className="mt-0.5 font-mono text-[11px] font-semibold text-gold-deep">{refNo}</div>
          <p className="mt-1.5 text-[11px] leading-4 text-slate-500">
            The applicant is notified immediately and the approval certificate is issued.
          </p>
          <div className="mt-3 flex justify-end gap-1.5">
            <button
              onClick={() => setOpen(false)}
              disabled={pending}
              className="rounded-md border border-line bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  await decideAction({ submissionId, decision: "APPROVE" });
                })
              }
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-emerald-700"
            >
              {pending ? <Loader2 className="size-3 animate-spin" /> : <Check className="size-3" />}
              {pending ? "Approving…" : "Confirm approval"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
