"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { markNotificationsReadAction } from "@/app/actions";

export type NotificationItem = {
  id: string;
  title: string;
  body: string;
  href: string | null;
  createdAt: string;
  read: boolean;
};

type Ctx = {
  unread: number;
  items: NotificationItem[];
  toasts: NotificationItem[];
  dismissToast: (id: string) => void;
  markAllRead: () => Promise<void>;
};

const NotificationsContext = createContext<Ctx | null>(null);

/**
 * Consume the shared notifications state. Must be rendered inside a
 * `<NotificationsProvider>` (installed once in the root layout).
 */
export function useNotifications(): Ctx {
  const ctx = useContext(NotificationsContext);
  if (!ctx) {
    throw new Error(
      "useNotifications must be used within NotificationsProvider",
    );
  }
  return ctx;
}

/** Poll cadence for `/api/notifications`. */
const POLL_MS = 12_000;
/** Toast auto-dismiss delay for freshly arrived unread items. */
const TOAST_TTL_MS = 6_500;

/**
 * Single owner of notifications state.
 *
 * Mounted once at the root layout — ABOVE `app/template.tsx`. Templates
 * remount their subtree on every route change; hoisting the provider
 * above the template means route changes no longer re-trigger the fetch
 * effect, so `/api/notifications` is called only:
 *   1. once when the provider first mounts, and
 *   2. every `POLL_MS` afterwards by a single interval.
 */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [toasts, setToasts] = useState<NotificationItem[]>([]);
  const seen = useRef<Set<string> | null>(null);
  const inflight = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    // hide notif
    // notification API call disabled temporarily — restore the block below
    // when the final caching/optimisation solution is in place.
    return;
    // cancel any in-flight duplicate so React StrictMode double-invoke,
    // rapid interval overlap, or a stalled request cannot pile up.
    // inflight.current?.abort();
    // const controller = new AbortController();
    // inflight.current = controller;
    // try {
    //   const res = await fetch("/api/notifications", {
    //     cache: "no-store",
    //     signal: controller.signal,
    //   });
    //   if (!res.ok) return;
    //   const data = (await res.json()) as {
    //     unread: number;
    //     items: NotificationItem[];
    //   };
    //   setUnread(data.unread);
    //   setItems(data.items);
    //   // Surface newly arrived unread items as transient toasts.
    //   const incoming = data.items.filter((n) => !n.read);
    //   if (seen.current === null) {
    //     seen.current = new Set(incoming.map((n) => n.id));
    //   } else {
    //     const fresh = incoming.filter((n) => !seen.current!.has(n.id));
    //     if (fresh.length) {
    //       fresh.forEach((n) => seen.current!.add(n.id));
    //       setToasts((cur) => [...cur, ...fresh].slice(-3));
    //       setTimeout(() => {
    //         setToasts((cur) =>
    //           cur.filter((t) => !fresh.some((f) => f.id === t.id)),
    //         );
    //       }, TOAST_TTL_MS);
    //     }
    //   }
    // } catch {
    //   /* aborted or offline — retry on next tick */
    // }
  }, []);

  useEffect(() => {
    // hide notif
    // notification API polling disabled temporarily — no mount fetch and no
    // interval. Re-enable together with the `load()` body above.
    return;
    // load();
    // const t = setInterval(load, POLL_MS);
    // return () => {
    //   clearInterval(t);
    //   inflight.current?.abort();
    // };
  }, [load]);

  const dismissToast = useCallback((id: string) => {
    setToasts((cur) => cur.filter((t) => t.id !== id));
  }, []);

  const markAllRead = useCallback(async () => {
    // optimistic — the panel opens instantly with the counter cleared.
    setUnread(0);
    setItems((cur) => cur.map((i) => ({ ...i, read: true })));
    await markNotificationsReadAction();
  }, []);

  return (
    <NotificationsContext.Provider
      value={{ unread, items, toasts, dismissToast, markAllRead }}
    >
      {children}
    </NotificationsContext.Provider>
  );
}
