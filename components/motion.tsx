"use client";

import { useEffect, useState } from "react";

/** Animated count-up number (eases out, tabular). */
export function CountUp({
  value,
  duration = 1000,
  suffix = "",
  className,
}: {
  value: number;
  duration?: number;
  suffix?: string;
  className?: string;
}) {
  const [v, setV] = useState(0);
  useEffect(() => {
    // Always start (or restart) the animation when this effect runs.
    //
    // A previous `started.current` ref was used to gate the animation to
    // "first mount only", but that interacted destructively with React
    // StrictMode's dev-mode double-invoke: the first effect set the ref to
    // true, cleanup cancelled the RAF, then the second effect saw the ref
    // as true and early-returned — leaving `v` stuck at 0. Removing the
    // gate lets the second invocation start a fresh RAF loop that runs to
    // completion, which is visually indistinguishable from a single mount.
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / duration);
      setV(Math.round(value * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return (
    <span className={`tnum ${className ?? ""}`}>
      {v}
      {suffix}
    </span>
  );
}
