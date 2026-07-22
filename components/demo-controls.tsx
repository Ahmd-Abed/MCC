"use client";

import { useState, useTransition } from "react";
import { Loader2, RotateCcw } from "lucide-react";
import { resetDemoAction } from "@/app/actions";

export function ResetButton() {
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  if (!confirming) {
    return (
      <button
        onClick={() => setConfirming(true)}
        className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-bold text-red-700 transition hover:bg-red-100"
      >
        <RotateCcw className="size-4" /> Reset demo data
      </button>
    );
  }

  return (
    <span className="flex items-center gap-2">
      <button
        disabled={pending}
        onClick={() => startTransition(async () => { await resetDemoAction(); })}
        className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-red-700 disabled:opacity-60"
      >
        {pending ? <Loader2 className="size-4 animate-spin" /> : <RotateCcw className="size-4" />}
        {pending ? "Clearing all data…" : "Confirm reset — clear all submissions"}
      </button>
      <button
        onClick={() => setConfirming(false)}
        disabled={pending}
        className="rounded-lg border border-line px-3 py-2.5 text-sm text-slate-500 hover:bg-slate-50"
      >
        Cancel
      </button>
    </span>
  );
}
