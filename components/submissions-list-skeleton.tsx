import { Card } from "./ui";

const ROWS = [0, 1, 2, 3, 4, 5];
const SCORE_WIDTHS = [88, 72, 61, 94, 55, 78];

/**
 * Loading skeleton for the submissions list (`/applicant/submissions`).
 *
 * Mirrors the real layout in `app/applicant/submissions/page.tsx` — the
 * count + CTA header row and the table Card with 7 columns (reference,
 * project, sheet, submitted, score, status, chevron). Kept in a separate
 * file from the dashboard skeleton so evolving one never regresses the
 * other. Shimmer palette comes from the global neutral `.skel` utility.
 */
export function SubmissionsListSkeleton() {
  return (
    <div className="animate-fade-up space-y-5">
      {/* header: count text + primary CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="skel h-4 w-56 max-w-full" />
        <div className="skel h-10 w-72 max-w-full rounded-lg" />
      </div>

      {/* table card */}
      <Card className="overflow-hidden">
        {/* table header row */}
        <div className="hidden border-b border-line bg-parchment/70 px-5 py-3 md:grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1fr)_1.25rem] md:items-center md:gap-4">
          <div className="skel h-3 w-20" />
          <div className="skel h-3 w-16" />
          <div className="skel h-3 w-12" />
          <div className="skel h-3 w-20" />
          <div className="skel h-3 w-12" />
          <div className="skel h-3 w-14" />
          <div />
        </div>

        {/* body rows */}
        <div className="divide-y divide-line/60">
          {ROWS.map((i) => (
            <div
              key={i}
              className="grid grid-cols-2 gap-x-4 gap-y-2 px-5 py-3.5 md:grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1fr)_1.25rem] md:items-center md:gap-4"
            >
              {/* reference */}
              <div className="skel h-3.5 w-32" />
              {/* project name (wider) */}
              <div className="skel h-3.5 w-full max-w-64" />
              {/* sheet */}
              <div className="skel h-3 w-20" />
              {/* submitted */}
              <div className="skel h-3 w-24" />
              {/* score row: number + bar */}
              <div className="flex items-center gap-2">
                <div className="skel h-3 w-8 shrink-0" />
                <div
                  className="skel h-1 shrink-0 rounded-full"
                  style={{ width: `${SCORE_WIDTHS[i] * 0.5}px` }}
                />
              </div>
              {/* status badge */}
              <div className="skel h-5 w-24 rounded-full" />
              {/* chevron */}
              <div className="hidden md:block">
                <div className="skel size-4 rounded" />
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
