"use client";

import { useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import Link from "next/link";
import { timeAgo, cn } from "@/lib/util";
import { useNotifications } from "./notifications-provider";

export function NotificationsBell() {
  const { unread, items, toasts, dismissToast, markAllRead } =
    useNotifications();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node))
        setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next && unread > 0) {
      await markAllRead();
    }
  };

  return (
    <div className="relative" ref={ref}>
      {/* live toasts */}
      <div className="fixed right-5 top-20 z-[75] flex w-96 flex-col gap-2">
        {toasts.map((n) => (
          <Link
            key={n.id}
            href={n.href ?? "#"}
            onClick={() => dismissToast(n.id)}
            className="animate-toast rounded-xl border border-gold/40 bg-ink px-4 py-3 shadow-2xl"
          >
            <div className="text-[13px] font-bold text-gold-bright">
              {n.title}
            </div>
            <div className="mt-0.5 line-clamp-2 text-xs text-slate-300">
              {n.body}
            </div>
          </Link>
        ))}
      </div>
      <button
        onClick={toggle}
        className="relative flex size-9 items-center justify-center rounded-lg border border-line bg-white text-slate-600 transition hover:border-gold hover:text-gold-deep"
        aria-label="Notifications"
      >
        <Bell className="size-4.5" />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex size-4.5 animate-pop items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-96 animate-pop overflow-hidden rounded-xl border border-line bg-white shadow-xl">
          <div className="border-b border-line bg-parchment px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Notifications
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-slate-400">
                No notifications yet
              </div>
            ) : (
              items.map((n) => (
                <Link
                  key={n.id}
                  href={n.href ?? "#"}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "block border-b border-line/60 px-4 py-3 transition last:border-0 hover:bg-gold-soft/40",
                    !n.read && "bg-gold-soft/25",
                  )}
                >
                  <div className="text-[13px] font-semibold text-ink">
                    {n.title}
                  </div>
                  <div className="mt-0.5 line-clamp-2 text-xs text-slate-500">
                    {n.body}
                  </div>
                  <div className="mt-1 text-[10px] uppercase tracking-wide text-slate-400">
                    {timeAgo(n.createdAt)}
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
