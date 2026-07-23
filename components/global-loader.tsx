"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { OfficialBrand } from "./official-brand";

function RouteComplete({ onComplete }: { onComplete: () => void }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const route = `${pathname}?${searchParams.toString()}`;

  useEffect(() => {
    onComplete();
  }, [route, onComplete]);

  return null;
}

export function GlobalLoaderProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("Loading page…");
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hideLoader = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
    setLoading(false);
  }, []);

  const showLoader = useCallback((nextMessage = "Loading page…") => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setMessage(nextMessage);
    setLoading(true);

    // Do not leave the application permanently blocked after a network error.
    timeoutRef.current = setTimeout(() => setLoading(false), 90_000);
  }, []);

  useEffect(() => {
    const onSubmit = (event: SubmitEvent) => {
      const form = event.target;
      if (
        !(form instanceof HTMLFormElement) ||
        form.target === "_blank" ||
        form.dataset.globalLoader === "false"
      ) {
        return;
      }

      const submitter = event.submitter;
      const label =
        submitter instanceof HTMLElement
          ? submitter.dataset.loadingMessage
          : undefined;
      if (label) showLoader(label);
    };

    document.addEventListener("submit", onSubmit, true);

    return () => {
      document.removeEventListener("submit", onSubmit, true);
    };
  }, [showLoader]);

  useEffect(() => {
    if (!loading) return;

    const previousOverflow = document.body.style.overflow;
    const previousCursor = document.documentElement.style.cursor;
    document.body.style.overflow = "hidden";
    document.documentElement.style.cursor = "wait";

    return () => {
      document.body.style.overflow = previousOverflow;
      document.documentElement.style.cursor = previousCursor;
    };
  }, [loading]);

  return (
    <>
      <Suspense fallback={null}>
        <RouteComplete onComplete={hideLoader} />
      </Suspense>

      <div inert={loading || undefined} aria-busy={loading}>
        {children}
      </div>

      {loading && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={message}
          className="fixed inset-0 z-[200] flex items-center justify-center bg-white/80 p-6 backdrop-blur-md"
        >
          <div className="w-full max-w-sm animate-pop rounded-2xl border border-line bg-white px-8 py-7 text-center shadow-2xl">
            <OfficialBrand className="mx-auto w-[140px]" />
            <div className="mx-auto mt-7 flex size-12 items-center justify-center rounded-full bg-gold-soft text-mcc-red">
              <Loader2 className="size-6 animate-spin" />
            </div>
            <div className="mt-4 text-sm font-bold text-ink">{message}</div>
            <div className="mt-1 text-xs text-slate-500">
              Please wait while the request completes.
            </div>
            <div className="mt-5 h-1 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full w-1/2 animate-[loader-slide_1.1s_ease-in-out_infinite] rounded-full bg-mcc-red" />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
