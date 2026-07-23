"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Command, FilePlus2, FolderOpen, LayoutDashboard, Search, SlidersHorizontal } from "lucide-react";
import { cn, STATUS_META } from "@/lib/util";

type Result = { id: string; ref: string; projectName: string; status: string; org: string; href: string };

export function CommandPalette({ role }: { role: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [idx, setIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  const actions =
    role === "APPLICANT"
      ? [
          { label: "Company Dashboard", href: "/applicant", icon: LayoutDashboard },
          { label: "New Surveillance Design Submission", href: "/applicant/new", icon: FilePlus2 },
          { label: "My Submissions", href: "/applicant/submissions", icon: FolderOpen },
          { label: "Settings", href: "/demo", icon: SlidersHorizontal },
        ]
      : [
          { label: "Engineer Dashboard", href: "/engineer", icon: LayoutDashboard },
          { label: "New Surveillance Design Submission", href: "/engineer/new", icon: FilePlus2 },
          { label: "My Submissions", href: "/engineer/submissions", icon: FolderOpen },
          { label: "Settings", href: "/demo", icon: SlidersHorizontal },
        ];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
        setQ("");
        setResults([]);
        setIdx(0);
      }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 30);
  }, [open]);

  const search = useCallback((value: string) => {
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(async () => {
      if (value.trim().length < 2) {
        setResults([]);
        return;
      }
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(value)}`, { cache: "no-store" });
        const data = await res.json();
        setResults(data.items ?? []);
        setIdx(0);
      } catch {}
    }, 180);
  }, []);

  const rows: { label: string; sub?: string; href: string; icon?: React.ElementType; status?: string }[] = [
    ...results.map((r) => ({
      label: `${r.ref} — ${r.projectName}`,
      sub: r.org,
      href: r.href,
      status: r.status,
    })),
    ...(q.trim().length < 2 ? actions.map((a) => ({ label: a.label, href: a.href, icon: a.icon })) : []),
  ];

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center bg-ink/45 p-6 pt-[16vh] backdrop-blur-sm" onClick={() => setOpen(false)}>
      <div className="w-full max-w-xl animate-pop overflow-hidden rounded-2xl border border-line bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
          <Search className="size-4.5 text-slate-400" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              search(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setIdx((i) => Math.min(rows.length - 1, i + 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
              if (e.key === "Enter" && rows[idx]) go(rows[idx].href);
            }}
            placeholder="Search submissions by reference, project or company…"
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"
          />
          <kbd className="rounded border border-line bg-parchment px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">ESC</kbd>
        </div>
        <div className="max-h-80 overflow-y-auto py-1.5">
          {rows.length === 0 && (
            <div className="px-4 py-8 text-center text-sm text-slate-400">
              {q.trim().length >= 2 ? "No matches." : "Type to search applications…"}
            </div>
          )}
          {rows.map((r, i) => {
            const Icon = r.icon ?? Command;
            return (
              <button
                key={`${r.href}-${i}`}
                onClick={() => go(r.href)}
                onMouseEnter={() => setIdx(i)}
                className={cn(
                  "flex w-full items-center gap-3 px-4 py-2.5 text-left transition",
                  i === idx ? "bg-gold-soft/70" : "hover:bg-parchment"
                )}
              >
                <Icon className="size-4 shrink-0 text-gold-deep" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold text-ink">{r.label}</span>
                  {r.sub && <span className="block truncate text-[11px] text-slate-400">{r.sub}</span>}
                </span>
                {r.status && (
                  <span className={cn("shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase", STATUS_META[r.status]?.cls)}>
                    {STATUS_META[r.status]?.label ?? r.status}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="flex items-center justify-between border-t border-line bg-parchment/70 px-4 py-2 text-[10px] text-slate-400">
          <span>↑↓ navigate · ↵ open</span>
          <span className="flex items-center gap-1 font-semibold"><Command className="size-3" />K to toggle</span>
        </div>
      </div>
    </div>
  );
}
