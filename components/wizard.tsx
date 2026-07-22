"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  FileText,
  Loader2,
  Sparkles,
} from "lucide-react";
import { createSubmissionAction } from "@/app/actions";
import {
  CATEGORIES,
  DECLARATIONS,
  EMIRATES,
  categoryById,
} from "@/lib/domain/categories";
import { Card, Spinner } from "./ui";
import { cn, LEVEL_META } from "@/lib/util";

type UploadedPage = {
  id: string;
  pageNo: number;
  floorLabel: string;
  camPrefix: string | null;
  cameraCount: number;
  levels: Record<string, number>;
  thumbUrl: string;
  imageUrl: string;
};
type UploadResult = {
  documentId: string;
  filename: string;
  pageCount: number;
  reused: boolean;
  validation: Record<string, boolean | number>;
  extras: string[];
  pages: UploadedPage[];
};

const STEPS = [
  "Project Information",
  "Upload & Validation",
  "Sheet Selection",
  "Smart Review",
];

const UPLOAD_FEED = [
  "Uploading engineering drawings…",
  "Rendering sheets at analysis resolution…",
  "Extracting CAD text layer…",
  "Indexing device schedules…",
  "Detecting drawing convention…",
];

export function SubmissionWizard() {
  const [step, setStep] = useState(0);
  const [projectName, setProjectName] = useState("");
  const [categoryId, setCategoryId] = useState("healthcare");
  const [emirate, setEmirate] = useState("Dubai");
  const [description, setDescription] = useState("");
  const [declarations, setDeclarations] = useState<string[]>(
    DECLARATIONS.map((d) => d.id),
  );

  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [dwgFile, setDwgFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [feedIdx, setFeedIdx] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [result, setResult] = useState<UploadResult | null>(null);
  const [validationShown, setValidationShown] = useState(0);
  const [pageId, setPageId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const dwgInput = useRef<HTMLInputElement>(null);

  const cat = categoryById(categoryId);
  const selectedPage = result?.pages.find((p) => p.id === pageId) ?? null;

  useEffect(() => {
    if (!uploading) return;
    const t = setInterval(
      () => setFeedIdx((i) => (i + 1) % UPLOAD_FEED.length),
      1100,
    );
    return () => clearInterval(t);
  }, [uploading]);

  const validationItems = useMemo(() => {
    if (!result) return [];
    const v = result.validation;
    return [
      { label: "File format — PDF engineering drawing", ok: !!v.format },
      {
        label: `${result.pageCount} sheets rendered for analysis`,
        ok: Number(v.pages) > 0,
      },
      {
        label: "CAD text layer detected (device & room schedules)",
        ok: !!v.textLayer,
      },
      {
        label: "MCC FOV colour convention recognised (GS-28)",
        ok: !!v.convention,
      },
      { label: "MCC title block located on sheets", ok: !!v.titleBlock },
      ...(result.extras.length
        ? [
            {
              label: `DWG source received (${result.extras.join(", ")}) — GS-23`,
              ok: true,
            },
          ]
        : []),
    ];
  }, [result]);

  useEffect(() => {
    if (!result) return;
    setValidationShown(0);
    const t = setInterval(() => {
      setValidationShown((n) => {
        if (n >= validationItems.length) {
          clearInterval(t);
          return n;
        }
        return n + 1;
      });
    }, 420);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  async function doUpload() {
    if (!pdfFile) return;
    setUploading(true);
    setUploadError(null);
    setResult(null);
    try {
      const fd = new FormData();
      fd.append("pdf", pdfFile);
      if (dwgFile) fd.append("extras", dwgFile);
      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Upload failed");
      setResult(data);
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  const step0Valid = projectName.trim().length >= 3;
  const validationDone =
    result != null && validationShown >= validationItems.length;

  function start() {
    if (!result || !pageId) return;
    startTransition(async () => {
      await createSubmissionAction({
        projectName,
        categoryId,
        emirate,
        description,
        declarations,
        documentId: result.documentId,
        pageId,
      });
    });
  }

  return (
    <div className="mx-auto max-w-5xl animate-fade-up">
      {/* stepper */}
      <div className="mb-6 flex items-center">
        {STEPS.map((label, i) => (
          <div
            key={label}
            className={cn(
              "flex items-center",
              i < STEPS.length - 1 && "flex-1",
            )}
          >
            <div className="flex items-center gap-2.5">
              <div
                className={cn(
                  "flex size-8 items-center justify-center rounded-full border text-xs font-bold transition",
                  i < step && "border-emerald-600 bg-emerald-600 text-white",
                  i === step && "border-gold bg-gold text-white",
                  i > step && "border-line bg-white text-slate-400",
                )}
              >
                {i < step ? <Check className="size-4" /> : i + 1}
              </div>
              <span
                className={cn(
                  "text-xs font-semibold",
                  i === step
                    ? "text-ink"
                    : i < step
                      ? "text-emerald-700"
                      : "text-slate-400",
                )}
              >
                {label}
              </span>
            </div>
            {i < STEPS.length - 1 && (
              <div
                className={cn(
                  "mx-3 h-px flex-1",
                  i < step ? "bg-emerald-500" : "bg-line",
                )}
              />
            )}
          </div>
        ))}
      </div>

      {/* Step 1 — project info */}
      {step === 0 && (
        <Card accent className="p-7">
          <h2 className="text-lg font-bold text-ink">Project Information</h2>
          <p className="mt-1 text-sm text-slate-500">
            Identify the facility whose surveillance design is being submitted
            for MCC approval.
          </p>
          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="md:col-span-2">
              <label className="text-xs font-semibold text-slate-600">
                Project name *
              </label>
              <input
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="e.g. Regional Medical Reference Laboratory — Dubai"
                className="mt-1.5 w-full rounded-lg border border-line px-3.5 py-2.5 text-sm outline-none transition focus:border-gold focus:ring-2 focus:ring-gold/20"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">
                Entity category (per MCC groupings) *
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm outline-none transition focus:border-gold"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <div className="mt-2 inline-flex items-center gap-2 rounded-md bg-gold-soft px-2.5 py-1 text-[11px] font-semibold text-gold-deep">
                Group {cat.group} · {cat.days}-day video retention (Manual p.5)
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">
                Emirate *
              </label>
              <select
                value={emirate}
                onChange={(e) => setEmirate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm outline-none transition focus:border-gold"
              >
                {EMIRATES.map((e) => (
                  <option key={e}>{e}</option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="text-xs font-semibold text-slate-600">
                Description
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                placeholder="Scope of the surveillance design package…"
                className="mt-1.5 w-full rounded-lg border border-line px-3.5 py-2.5 text-sm outline-none transition focus:border-gold focus:ring-2 focus:ring-gold/20"
              />
            </div>
            <div className="md:col-span-2">
              <div className="text-xs font-semibold text-slate-600">
                Declarations
              </div>
              <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2">
                {DECLARATIONS.map((d) => (
                  <label
                    key={d.id}
                    className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line bg-parchment/60 px-3 py-2.5 text-xs leading-4 text-slate-600 transition hover:border-gold/60"
                  >
                    <input
                      type="checkbox"
                      checked={declarations.includes(d.id)}
                      onChange={(e) =>
                        setDeclarations((cur) =>
                          e.target.checked
                            ? [...cur, d.id]
                            : cur.filter((x) => x !== d.id),
                        )
                      }
                      className="mt-0.5 accent-[#c8122e]"
                    />
                    <span>
                      {d.label}{" "}
                      <span className="font-semibold text-gold-deep">
                        ({d.clause})
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Step 2 — upload & validation */}
      {step === 1 && (
        <Card accent className="p-7">
          <h2 className="text-lg font-bold text-ink">Upload Documents</h2>
          <p className="mt-1 text-sm text-slate-500">
            Engineering drawings (PDF) are analysed directly; the DWG source is
            retained per GS-23.
          </p>

          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-[2fr_1fr]">
            <button
              onClick={() => fileInput.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f && f.name.toLowerCase().endsWith(".pdf")) {
                  setPdfFile(f);
                  setResult(null);
                  setPageId(null);
                }
              }}
              className={cn(
                "flex min-h-40 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 text-center transition",
                dragging
                  ? "scale-[1.01] border-gold bg-gold-soft shadow-lg"
                  : pdfFile
                    ? "border-gold bg-gold-soft/50"
                    : "border-line bg-parchment/50 hover:border-gold/70",
              )}
            >
              <CloudUpload className="size-8 text-gold-deep" />
              {pdfFile ? (
                <>
                  <div className="text-sm font-semibold text-ink">
                    {pdfFile.name}
                  </div>
                  <div className="text-xs text-slate-500">
                    {(pdfFile.size / 1024 / 1024).toFixed(1)} MB · click to
                    replace
                  </div>
                </>
              ) : (
                <>
                  <div className="text-sm font-semibold text-ink">
                    Engineering drawings (PDF) *
                  </div>
                  <div className="text-xs text-slate-500">
                    Click to browse — surveillance layout sheets
                  </div>
                </>
              )}
            </button>
            <button
              onClick={() => dwgInput.current?.click()}
              className={cn(
                "flex min-h-40 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 text-center transition",
                dwgFile
                  ? "border-gold bg-gold-soft/50"
                  : "border-line bg-parchment/50 hover:border-gold/70",
              )}
            >
              <FileText className="size-7 text-slate-400" />
              <div className="text-sm font-semibold text-slate-600">
                {dwgFile ? dwgFile.name : "CAD source (DWG)"}
              </div>
              <div className="text-xs text-slate-400">Optional</div>
            </button>
            <input
              ref={fileInput}
              type="file"
              accept="application/pdf,.pdf"
              hidden
              onChange={(e) => {
                setPdfFile(e.target.files?.[0] ?? null);
                setResult(null);
                setPageId(null);
              }}
            />
            <input
              ref={dwgInput}
              type="file"
              accept=".dwg,.dxf"
              hidden
              onChange={(e) => setDwgFile(e.target.files?.[0] ?? null)}
            />
          </div>

          {uploadError && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
              {uploadError}
            </div>
          )}

          {!result && (
            <button
              onClick={doUpload}
              disabled={!pdfFile || uploading}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink-2 disabled:opacity-40"
            >
              {uploading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CloudUpload className="size-4" />
              )}
              {uploading ? UPLOAD_FEED[feedIdx] : "Upload & validate"}
            </button>
          )}

          {result && (
            <div className="mt-6 rounded-xl border border-line bg-parchment/50 p-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Automated validation
              </div>
              <div className="mt-3 space-y-2">
                {validationItems.map((item, i) => {
                  const shown = i < validationShown;
                  return (
                    <div
                      key={item.label}
                      className={cn(
                        "flex items-center gap-2.5 text-[13px] transition",
                        shown ? "text-slate-700" : "text-slate-300",
                      )}
                    >
                      {shown ? (
                        <Check
                          className={cn(
                            "size-4 shrink-0",
                            item.ok ? "text-emerald-600" : "text-amber-500",
                          )}
                        />
                      ) : (
                        <Spinner className="size-3.5 border-slate-300" />
                      )}
                      {item.label}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Step 3 — sheet selection */}
      {step === 2 && result && (
        <Card accent className="p-7">
          <h2 className="text-lg font-bold text-ink">
            Select the sheet for Smart Review
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {result.pageCount} floor sheets were recognised in{" "}
            <span className="font-medium">{result.filename}</span>. Choose the
            drawing in scope for this submission.
          </p>
          <div className="mt-5 grid max-h-[520px] grid-cols-2 gap-4 overflow-y-auto pr-1 md:grid-cols-3 xl:grid-cols-4">
            {result.pages.map((p) => (
              <button
                key={p.id}
                onClick={() => setPageId(p.id)}
                className={cn(
                  "group overflow-hidden rounded-xl border-2 bg-white text-left shadow-sm transition",
                  pageId === p.id
                    ? "border-gold ring-2 ring-gold/30"
                    : "border-line hover:border-gold/60",
                )}
              >
                <div className="relative aspect-[1191/842] w-full overflow-hidden bg-slate-50">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={p.thumbUrl}
                    alt={p.floorLabel}
                    className="h-full w-full object-cover transition group-hover:scale-[1.03]"
                    loading="lazy"
                  />
                  {pageId === p.id && (
                    <div className="absolute right-2 top-2 flex size-6 items-center justify-center rounded-full bg-gold text-white shadow">
                      <Check className="size-4" />
                    </div>
                  )}
                </div>
                <div className="px-3 py-2.5">
                  <div className="text-[13px] font-bold text-ink">
                    {p.floorLabel}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Sheet {p.pageNo} · {p.cameraCount} cameras scheduled
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {Object.entries(p.levels ?? {})
                      .filter(([lvl]) => lvl !== "UNASSIGNED")
                      .map(([lvl, n]) => (
                        <span
                          key={lvl}
                          title={`${LEVEL_META[lvl]?.label ?? lvl}: ${n}`}
                          className="flex items-center gap-1 rounded bg-parchment px-1.5 py-0.5 text-[9px] font-bold text-slate-500"
                        >
                          <span
                            className="size-1.5 rounded-full"
                            style={{ background: LEVEL_META[lvl]?.color }}
                          />
                          {n}
                        </span>
                      ))}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </Card>
      )}

      {/* Step 4 — review & start */}
      {step === 3 && result && selectedPage && (
        <Card accent className="p-7">
          <h2 className="text-lg font-bold text-ink">Ready for Smart Review</h2>
          <p className="mt-1 text-sm text-slate-500">
            Confirm the submission scope and launch the AI review.
          </p>
          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-[1.2fr_1fr]">
            <div className="space-y-4">
              <dl className="grid grid-cols-2 gap-4">
                <Meta k="Project" v={projectName} />
                <Meta k="Emirate" v={emirate} />
                <Meta k="Entity category" v={cat.label} />
                <Meta
                  k="Grouping / retention"
                  v={`Group ${cat.group} · ${cat.days} days`}
                />
                <Meta
                  k="Drawing package"
                  v={`${result.filename} (${result.pageCount} sheets)`}
                />
                <Meta
                  k="Sheet in scope"
                  v={`${selectedPage.floorLabel} — ${selectedPage.cameraCount} cameras`}
                />
              </dl>
              <div className="rounded-lg bg-parchment px-4 py-3 text-xs leading-5 text-slate-600">
                The platform will interpret the drawing, evaluate coverage against the required
                levels, verify {""}
                <span className="font-semibold">seven MCC compliance checks</span> and generate the
                compliance report automatically. The MCC engineer is notified when the analysis
                completes.
              </div>
              <button
                onClick={start}
                disabled={pending}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gold px-6 py-3.5 text-sm font-bold text-white shadow transition hover:brightness-105 disabled:opacity-60"
              >
                {pending ? (
                  <Loader2 className="size-4.5 animate-spin" />
                ) : (
                  <Sparkles className="size-4.5" />
                )}
                {pending ? "Initialising Smart Review…" : "Start Smart Review"}
              </button>
            </div>
            <div className="blueprint-dark overflow-hidden rounded-xl border border-slate-700/60 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={selectedPage.imageUrl}
                alt={selectedPage.floorLabel}
                className="w-full rounded-md"
                style={{ boxShadow: "0 0 50px rgba(200,18,46,0.14)" }}
              />
              <div className="mt-2 text-center text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {selectedPage.floorLabel} · ready for interpretation
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* nav */}
      <div className="mt-5 flex items-center justify-between">
        <button
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          disabled={step === 0 || pending}
          className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-4 py-2 text-sm font-medium text-slate-600 transition hover:border-gold disabled:opacity-40"
        >
          <ChevronLeft className="size-4" /> Back
        </button>
        {step < 3 && (
          <button
            onClick={() => setStep((s) => s + 1)}
            disabled={
              (step === 0 && !step0Valid) ||
              (step === 1 && !validationDone) ||
              (step === 2 && !pageId)
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-5 py-2 text-sm font-semibold text-white transition hover:bg-ink-2 disabled:opacity-40"
          >
            Continue <ChevronRight className="size-4" />
          </button>
        )}
      </div>
    </div>
  );
}

function Meta({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
        {k}
      </dt>
      <dd className="mt-0.5 text-[13px] font-medium leading-4 text-ink">{v}</dd>
    </div>
  );
}
