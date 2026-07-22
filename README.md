# MCC Smart Design Approval Platform — Demo

AI-assisted review of CCTV surveillance designs against the **MCC Manual of Standards for
Surveillance Devices V2.0 (2023)**. Demonstration build by Netways.

The portal really ingests the drawing PDF (page rendering, CAD-text extraction with
coordinates, coverage-zone extraction from the GS-28 colour convention) and persists every
entity in a local database. The *judgment layer* (scores, verdicts, findings) is simulated
through fixtures authored from the real drawings, referenced to real MCC clauses.

## Prerequisites

- **Node.js 20+** (built and verified on Node 25)
- **poppler** (`pdftoppm`, `pdftotext`, `pdfinfo` — used for PDF ingestion)
  ```bash
  brew install poppler          # macOS
  ```

## First-time setup

```bash
npm install
npx prisma db push            # creates data/demo.db
npx tsx prisma/seed.ts        # demo accounts + ingests source-data/Project.pdf (~20 s); 0 submissions
```

The portal starts **empty** — every dashboard figure builds up from real submissions made
through the UI. The in-app reset (`Settings → Reset demo data`) returns to this empty state.

## Run

```bash
npm run build && npm start    # production — http://localhost:3000
# or: npm run dev
```

Everything is local and offline — no external calls at runtime.

## Demo personas

| Role | Email | Password |
|---|---|---|
| Applicant — Al Noor Engineering Consultants | `applicant@alnoor-demo.ae` | `Demo@2026` |
| MCC Engineer | `engineer@mcc-demo.ae` | `Demo@2026` |

The login page has one-click persona cards.

## The demo in 60 seconds

1. **Run A (compliant)** — Applicant → *New Submission* → upload `Project.pdf`
   (also at `source-data/Project.pdf`) → select **Ground Floor** → *Start Smart Review* →
   watch interpretation/coverage/verification → ✅ *Recommended for Approval* →
   Engineer dashboard → *Approve* → certificate + report PDFs.
2. **Run B (revision)** — same flow, select **Level 04** → 6 real, drawing-derived findings
   (archive room, gas room, material stores…) → Engineer → *Request Revision* + comment.
3. **Close the loop** — Applicant opens the returned case → *Submit Revised Design* →
   **Level 02** → passes → Engineer approves from the dashboard row.

## Demo controls (`/demo`)

- **Pipeline speed** — Presentation (~40 s) / Fast (~11 s) / Instant.
- **Scenario override** — outcome normally derives from the selected sheet; can be forced.
- **Reset demo data** — wipes live activity, restores pristine seeded state in seconds
  (drawing assets are kept).

See `../docs/DEMO-RUNBOOK.md` for the full presenter script and
`../docs/DEMO-IMPLEMENTATION-PLAN.md` for architecture and scope.

## How the "AI" works (honest-simulation)

| Step | Real or simulated |
|---|---|
| PDF rendering, thumbnails | **Real** (poppler, 200 DPI) |
| Camera/room/zone extraction incl. coordinates & device tags | **Real** (`pdftotext -bbox-layout`) |
| Coverage overlays per level | **Real** (colour-mask extraction per MCC GS-28) |
| Resolution/mount-height checks, retention mapping | **Real** (computed from extracted data) |
| Scores, risk, findings, recommendations | **Simulated** (fixtures per floor, clause-referenced, anchored to real geometry) |

Uploading an unknown PDF still works: real extraction runs and the case is routed to
"manual review" instead of scoring.
