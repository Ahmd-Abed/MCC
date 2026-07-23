import { loginAction } from "@/app/actions";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  Building2,
  BadgeCheck,
  ScanSearch,
  FileCheck2,
  LayoutDashboard,
} from "lucide-react";
import { OfficialBrand } from "@/components/official-brand";

export const metadata = { title: "Sign in" };

const personas = [
  {
    email: "applicant@alnoor-demo.ae",
    name: "Eng. Sara Al Mansoori",
    role: "Engineering Company",
    badgeClass: "bg-ink text-white",
    org: "Al Noor Engineering Consultants",
    icon: <Building2 className="size-5" />,
    hint: "Submits surveillance designs for approval",
  },
  {
    email: "engineer@mcc-demo.ae",
    name: "Eng. Khalid Al Suwaidi",
    role: "MCC Engineer",
    badgeClass: "bg-mcc-red text-white",
    org: "Monitoring and Control Center",
    icon: <BadgeCheck className="size-5" />,
    hint: "Reviews AI findings and approves by exception",
  },
];

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <div className="flex min-h-screen">
      {/* brand panel */}
      <div className="blueprint-dark relative hidden w-[46%] flex-col justify-between overflow-hidden p-12 text-white lg:flex">
        <div className="pointer-events-none absolute inset-x-0 animate-scanline opacity-50">
          <div className="h-px bg-gradient-to-r from-transparent via-gold/70 to-transparent shadow-[0_0_26px_3px_rgba(200,18,46,0.35)]" />
        </div>
        <div>
          <div className="h-[145px] w-[220px] overflow-hidden rounded-2xl bg-white/95 shadow-[0_12px_35px_rgba(0,0,0,0.28)] ring-1 ring-white/15">
            <OfficialBrand
              priority
              className="mx-auto w-[215px] -translate-y-[39px]"
            />
          </div>
          <div className="mt-3 flex w-fit items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5">
            <span className="h-3 w-0.5 rounded-full bg-mcc-red" />
            <span className="text-[10px] font-semibold tracking-wide text-slate-200">
              Smart Design Approval Platform
            </span>
          </div>
        </div>

        <div>
          <h1 className="max-w-md text-4xl font-bold leading-tight tracking-tight">
            Surveillance design approval,{" "}
            <span className="text-gold">reviewed by AI.</span>
          </h1>
          <p className="mt-4 max-w-md text-sm leading-6 text-slate-300">
            The platform interprets engineering drawings, analyses camera
            coverage and verifies compliance with the MCC Manual of Standards —
            so engineers manage by exception instead of reviewing every sheet.
          </p>
          <div className="stagger mt-8 space-y-3.5 text-sm text-slate-200">
            <div className="flex items-center gap-3">
              <ScanSearch className="size-4 text-gold" /> Automatic drawing
              interpretation & element recognition
            </div>
            <div className="flex items-center gap-3">
              <LayoutDashboard className="size-4 text-gold" /> Coverage heatmaps
              and field-of-view visualisation
            </div>
            <div className="flex items-center gap-3">
              <FileCheck2 className="size-4 text-gold" /> Instant compliance
              reports & approval certificates
            </div>
          </div>
        </div>

        <div className="text-xs text-slate-400">
          Manual of Standards for Surveillance Devices · V2.0 (2023) —
          demonstration build by Netways
        </div>
      </div>

      {/* sign-in panel */}
      <div className="relative flex flex-1 items-center justify-center p-8">
        <div className="absolute right-6 top-6">
          <ThemeToggle />
        </div>
        <div className="w-full max-w-md animate-fade-up">
          <div className="mb-8 lg:hidden">
            <div className="h-[112px] w-[180px] overflow-hidden">
              <OfficialBrand
                priority
                className="mx-auto w-[180px] -translate-y-[32px]"
              />
            </div>
            <div className="mt-3 text-sm font-bold text-ink">
              MCC Smart Design Approval Platform
            </div>
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-ink">
            Sign in
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Choose a demo persona or use your credentials.
          </p>

          {error ? (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
              Invalid email or password.
            </div>
          ) : null}

          <div className="mt-6 space-y-3">
            {personas.map((p) => (
              <form key={p.email} action={loginAction}>
                <input type="hidden" name="email" value={p.email} />
                <input type="hidden" name="password" value="Demo@2026" />
                <button
                  type="submit"
                  data-loading-message={`Signing in as ${p.name}…`}
                  className="group flex w-full items-center gap-4 rounded-xl border border-line bg-white p-4 text-left shadow-sm transition hover:border-gold hover:shadow-md"
                >
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-gold-soft text-gold-deep">
                    {p.icon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-ink">
                        {p.name}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide shadow-sm ${p.badgeClass}`}
                      >
                        {p.role}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-xs text-slate-500">
                      {p.org}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-400">
                      {p.hint}
                    </div>
                  </div>
                </button>
              </form>
            ))}
          </div>

          <div className="my-6 flex items-center gap-3 text-[11px] uppercase tracking-wider text-slate-400">
            <div className="h-px flex-1 bg-line" /> or continue with email{" "}
            <div className="h-px flex-1 bg-line" />
          </div>

          <form action={loginAction} className="space-y-3">
            <input
              name="email"
              type="email"
              required
              placeholder="Email address"
              className="w-full rounded-lg border border-line bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-gold focus:ring-2 focus:ring-gold/20"
            />
            <input
              name="password"
              type="password"
              required
              placeholder="Password"
              className="w-full rounded-lg border border-line bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-gold focus:ring-2 focus:ring-gold/20"
            />
            <button
              type="submit"
              data-loading-message="Signing in…"
              className="w-full rounded-lg bg-ink px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-ink-2"
            >
              Sign in
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
