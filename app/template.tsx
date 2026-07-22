"use client";

/**
 * Page-level transition: keep this opacity-only. Translating this root wrapper
 * moves full-bleed page backgrounds and fixed shell chrome away from the
 * viewport edge, briefly exposing the body background during navigation.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="animate-page-fade">{children}</div>;
}
