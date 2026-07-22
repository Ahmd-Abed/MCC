import { cn } from "@/lib/util";

export function OfficialBrand({
  className,
  priority = false,
  light: _light = false,
}: {
  className?: string;
  priority?: boolean;
  /**
   * Reserved for a future white/inverted lockup on dark surfaces.
   * Currently a no-op — only one SVG is shipped (`/MCC_LOGO.svg`).
   */
  light?: boolean;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/MCC_LOGO.svg"
      alt="MCC — Monitoring and Control Center"
      width={848}
      height={224}
      fetchPriority={priority ? "high" : "auto"}
      className={cn("h-auto max-w-full shrink-0 object-contain", className)}
    />
  );
}
