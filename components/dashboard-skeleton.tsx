import { Card } from "./ui";

const BAR_HEIGHTS = [42, 68, 55, 82, 47, 74, 61, 90];
const HBAR_WIDTHS = [85, 68, 52, 38];
const SEV_WIDTHS = [72, 58, 44, 30];

/**
 * Loading skeleton for the applicant dashboard (`/applicant`).
 *
 * Mirrors the real layout in `app/applicant/page.tsx` — greeting hero,
 * 4-column KPI stat row, requires-action + design-quality split, three
 * analytics cards, and the bottom info strip — so the loading state feels
 * like the actual page is progressively materialising. Each block sits
 * inside a real `Card` frame (border, shadow, accent-top stripe) with
 * shimmering `.skel` placeholders filling only the content regions.
 *
 * Shimmer palette comes from the global `.skel` utility (neutral gray).
 */
export function DashboardSkeleton() {
  return (
    <div className="animate-fade-up space-y-5">
      {/* Greeting hero */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <div className="skel h-7 w-64 max-w-full" />
          <div className="skel h-4 w-88 max-w-full" />
        </div>
        <div className="skel h-12 w-72 max-w-full rounded-xl" />
      </div>

      {/* KPI stat row */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Card key={i} accent className="p-5">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="skel h-3 w-28" />
                <div className="skel h-8 w-20" />
                <div className="skel h-3 w-32" />
              </div>
              <div className="skel size-10 shrink-0 rounded-lg" />
            </div>
          </Card>
        ))}
      </div>

      {/* Requires action (2/3) + Design Quality (1/3) */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card accent className="xl:col-span-2">
          <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-3.5">
            <div className="skel h-4 w-40" />
            <div className="skel h-3 w-32" />
          </div>

          {[0, 1].map((i) => (
            <div
              key={i}
              className="flex flex-wrap items-center justify-between gap-3 border-b border-line/60 px-5 py-4"
            >
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-center gap-2.5">
                  <div className="skel h-3 w-24" />
                  <div className="skel h-5 w-28 rounded-full" />
                </div>
                <div className="skel h-4 w-64 max-w-full" />
                <div className="skel h-3 w-72 max-w-full" />
              </div>
              <div className="skel h-9 w-36 shrink-0 rounded-lg" />
            </div>
          ))}

          <div className="space-y-2.5 border-t border-line bg-parchment/40 px-5 py-3.5">
            <div className="skel h-3 w-36" />
            {[0, 1].map((i) => (
              <div key={i} className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="skel size-2 shrink-0 rounded-full" />
                  <div className="skel h-3 w-24 shrink-0" />
                  <div className="skel h-3 w-40 max-w-full" />
                </div>
                <div className="skel h-3 w-32 shrink-0" />
              </div>
            ))}
          </div>
        </Card>

        <Card accent className="p-5">
          <div className="skel h-4 w-32" />
          <div className="mt-6 flex justify-center py-1">
            <div className="skel size-32 rounded-full" />
          </div>
          <div className="mt-6 space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center justify-between gap-3">
                <div className="skel h-3 w-32" />
                <div className="skel h-3 w-16" />
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Chart · chart · stacked cards */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card accent className="p-5">
          <div className="skel h-4 w-56" />
          <div className="mt-6 flex h-28 items-end justify-between gap-2">
            {BAR_HEIGHTS.map((h, i) => (
              <div
                key={i}
                className="skel w-full rounded-sm"
                style={{ height: `${h}%` }}
              />
            ))}
          </div>
          <div className="mt-3 flex justify-between">
            {BAR_HEIGHTS.map((_, i) => (
              <div key={i} className="skel h-2.5 w-6" />
            ))}
          </div>
        </Card>

        <Card accent className="p-5">
          <div className="skel h-4 w-40" />
          <div className="mt-1.5 skel h-3 w-56 max-w-full" />
          <div className="mt-4 space-y-3">
            {HBAR_WIDTHS.map((w, i) => (
              <div key={i} className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="skel h-3 w-28" />
                  <div className="skel h-3 w-6" />
                </div>
                <div
                  className="skel h-2 rounded-full"
                  style={{ width: `${w}%` }}
                />
              </div>
            ))}
          </div>
          <div className="mt-4 space-y-2 border-t border-line pt-3">
            <div className="skel h-2.5 w-32" />
            {SEV_WIDTHS.map((w, i) => (
              <div key={i} className="flex items-center justify-between gap-3">
                <div className="skel h-3 w-20 shrink-0" />
                <div
                  className="skel h-2 rounded-full"
                  style={{ width: `${w}%` }}
                />
              </div>
            ))}
          </div>
        </Card>

        <div className="space-y-4">
          <Card accent>
            <div className="border-b border-line px-5 py-3">
              <div className="skel h-4 w-52" />
            </div>
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-3 border-b border-line/60 px-5 py-2.5 last:border-0"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="skel h-3 w-20" />
                  <div className="skel h-3 w-40 max-w-full" />
                </div>
                <div className="skel h-7 w-24 shrink-0 rounded-md" />
              </div>
            ))}
          </Card>

          <Card accent>
            <div className="border-b border-line px-5 py-3">
              <div className="skel h-4 w-40" />
            </div>
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="space-y-1.5 border-b border-line/60 px-5 py-2.5 last:border-0"
              >
                <div className="skel h-3 w-52 max-w-full" />
                <div className="skel h-3 w-72 max-w-full" />
                <div className="skel h-2 w-24" />
              </div>
            ))}
          </Card>
        </div>
      </div>

      {/* Bottom info bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white px-5 py-3">
        <div className="skel h-3 w-72 max-w-full" />
        <div className="skel h-3 w-40 max-w-full" />
      </div>
    </div>
  );
}
