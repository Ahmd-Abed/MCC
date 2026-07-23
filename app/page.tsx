import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  BadgeCheck,
  FileCheck2,
  Radar,
  ScanSearch,
} from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { CountUp } from "@/components/motion";
import { OfficialBrand } from "@/components/official-brand";

export default async function Home() {
  const user = await getSessionUser();
  if (user) redirect(user.role === "ENGINEER" ? "/engineer" : "/applicant");

  return (
    <div className="blueprint-dark relative min-h-screen overflow-hidden text-white">
      {/* ambient scan */}
      <div className="pointer-events-none absolute inset-x-0 animate-scanline opacity-60">
        <div className="h-px bg-gradient-to-r from-transparent via-gold/70 to-transparent shadow-[0_0_30px_4px_rgba(200,18,46,0.32)]" />
      </div>
      <div className="pointer-events-none absolute -left-40 top-1/3 size-[560px] rounded-full bg-gold/[0.05] blur-3xl" />
      <div className="pointer-events-none absolute -right-40 bottom-0 size-[480px] rounded-full bg-gold/[0.05] blur-3xl" />

      {/* nav */}
      <header className="relative z-10 flex items-center justify-between px-10 py-6">
        <OfficialBrand
          light
          priority
          className="w-[130px] drop-shadow-[0_5px_18px_rgba(0,0,0,0.25)]"
        />
        <Link
          href="/login"
          className="rounded-lg border border-gold/50 px-4 py-2 text-sm font-semibold text-gold transition hover:bg-gold hover:text-ink"
        >
          Enter Portal
        </Link>
      </header>

      {/* hero */}
      <main className="relative z-10 mx-auto max-w-5xl px-10 pt-[9vh] text-center">
        <div className="stagger">
          <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-gold/40 bg-gold/10 px-4 py-1.5 text-xs font-semibold tracking-wide text-gold-bright">
            <Radar className="size-3.5" /> AI-ASSISTED SURVEILLANCE DESIGN
            REVIEW
          </div>
          <h1 className="mx-auto mt-7 max-w-3xl text-5xl font-bold leading-[1.08] tracking-tight md:text-6xl">
            Every drawing reviewed.
            <br />
            <span className="bg-gradient-to-r from-gold-bright via-gold to-gold-deep bg-clip-text text-transparent">
              Every clause verified.
            </span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-[15px] leading-7 text-slate-300">
            The platform interprets surveillance engineering drawings, analyses
            camera coverage and verifies compliance with the MCC Manual of
            Standards for Surveillance Devices — so engineers approve by
            exception, not by reading every sheet.
          </p>
          <div className="mt-9 flex items-center justify-center gap-3">
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-xl bg-gold px-7 py-3.5 text-sm font-bold text-white shadow-[0_8px_40px_rgba(200,18,46,0.32)] transition hover:brightness-110"
            >
              Enter Portal <ArrowRight className="size-4.5" />
            </Link>
          </div>
        </div>

        {/* stat strip */}
        <div className="mx-auto mt-14 grid max-w-3xl grid-cols-2 gap-px overflow-hidden rounded-2xl border border-slate-700/60 bg-slate-700/60 md:grid-cols-4">
          {[
            { v: 27, suffix: "", label: "Automated MCC checks" },
            { v: 200, suffix: "+", label: "Devices recognised per package" },
            { v: 40, suffix: " s", label: "Per-sheet AI analysis" },
            { v: 4, suffix: "", label: "Coverage levels evaluated" },
          ].map((s) => (
            <div key={s.label} className="bg-ink/90 px-5 py-6">
              <div className="text-3xl font-bold text-gold-bright">
                <CountUp value={s.v} suffix={s.suffix} duration={1400} />
              </div>
              <div className="mt-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                {s.label}
              </div>
            </div>
          ))}
        </div>

        {/* feature trio */}
        <div className="stagger mx-auto mt-12 grid max-w-4xl grid-cols-1 gap-4 pb-16 md:grid-cols-3">
          {[
            {
              icon: <ScanSearch className="size-5" />,
              title: "Drawing interpretation",
              body: "Cameras, rooms and zones extracted from the CAD text layer with device schedules and coordinates.",
            },
            {
              icon: <Radar className="size-5" />,
              title: "Coverage analysis",
              body: "Field-of-view zones read from the GS-28 colour convention and evaluated against required levels.",
            },
            {
              icon: <FileCheck2 className="size-5" />,
              title: "Instant compliance",
              body: "Clause-referenced checklist, findings with corrective actions, reports and approval certificates.",
            },
          ].map((f) => (
            <div
              key={f.title}
              className="rounded-2xl border border-slate-700/60 bg-ink/80 p-6 text-left transition hover:border-gold/50"
            >
              <div className="flex size-10 items-center justify-center rounded-lg bg-gold/15 text-gold-bright">
                {f.icon}
              </div>
              <div className="mt-4 flex items-center gap-2 text-sm font-bold">
                {f.title} <BadgeCheck className="size-4 text-gold" />
              </div>
              <p className="mt-2 text-xs leading-5 text-slate-400">{f.body}</p>
            </div>
          ))}
        </div>
      </main>

      <footer className="relative z-10 border-t border-slate-800 px-10 py-5 text-center text-[11px] text-slate-500">
        Manual of Standards for Surveillance Devices · V2.0 (2023) —
        demonstration build by Netways
      </footer>
    </div>
  );
}
