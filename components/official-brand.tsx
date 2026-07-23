import { cn } from "@/lib/util";

export function OfficialBrand({
  className,
  priority = false,
  light = false,
}: {
  className?: string;
  priority?: boolean;
  /** Adds contrast behind the transparent logo on dark surfaces. */
  light?: boolean;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/MCC_LOGO_Transparent.png"
      alt="MCC — Monitoring and Control Center"
      width={500}
      height={500}
      fetchPriority={priority ? "high" : "auto"}
      className={cn(
        "h-auto max-w-full shrink-0 object-contain",
        light && "rounded-xl bg-white/95 p-2 shadow-sm",
        className,
      )}
    />
  );
}
