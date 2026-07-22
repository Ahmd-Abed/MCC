import { createHash } from "crypto";
import fs from "fs";
import path from "path";
import { db, STORAGE } from "../db";
import {
  extractBboxLayout,
  parseBboxPages,
  pdfPageCount,
  renderPage,
  type PageText,
  type TextLine,
} from "./poppler";
import {
  ANALYSIS_X_MAX,
  buildMasks,
  loadRaw,
  locateCameraSymbol,
  sampleLevel,
  type RawImage,
} from "./masks";

export type IngestResult = {
  documentId: string;
  filename: string;
  pageCount: number;
  reused: boolean;
  validation: {
    format: boolean;
    pages: number;
    textLayer: boolean;
    convention: boolean;
    titleBlock: boolean;
  };
};

const FLOOR_LABELS: Record<string, string> = {
  BS01: "Basement 01", B02: "Basement 02", B03: "Basement 03", B04: "Basement 04",
  MF: "Mezzanine Floor", GF: "Ground Floor", L01: "Level 01", L02: "Level 02",
  L03: "Level 03", L04: "Level 04", L05: "Level 05", L15: "Level 15",
};

const CAM_RE = /\b([A-Z]{1,2}\s?\.?\s?\d{0,2})\s*CAM\s*[-–]?\s*(\d{1,3})\b/;
const CODE_RE = /^\d{2}-\d{2}-\d{3}$/;
const RES_RE = /(\d{3,4})\s*X\s*(\d{3,4})/i;

const ZONE_STOPWORDS = new Set([
  "SYMBOL", "AREA COVERAGE", "DESCRIPTION", "QTY.", "QTY", "TOTAL CAMERAS",
  "IDENTIFICATION", "RECOGNITION", "DETECTION", "CLIENT", "REQUIREMENT",
  "CAMERA", "BULLET DETECTION", "DRAWING TITLE :", "DRAWING TITLE",
  "PROJECT NAME :", "PROJECT NAME", "REVIEWED BY :", "SYSTEM INTEGRATOR :",
  "MCC ENTITY ID :", "MCC STAMP :", "CLIENT :", "BENCH", "CABINET", "CABINETS",
  "BENCH + CABINET", "GP", "M", "W.M.", "FHC", "CH.", "SH.", "WARDROBE",
  "MIRROR", "EXISTING", "(EXISTING)", "PPE DISPOSAL", "PPE DISPOSAL BIN",
  "FOLDABLE PARTITION", "SLIDING DOOR CABINET", "ACCESS", "CONTROL",
  "ACCESS CONTROL", "COLD LINE", "VENDING MACHINE", "COFFEE MACHINE",
]);

const ZONE_KEEP_SHORT = new Set(["IN", "OUT", "H.K.", "LAB", "PCR", "H.V.", "L.V."]);

const ZONE_STOP_PATTERNS = [
  /^LEAD TO/, /^FROM /, /^TO /, /^LENGTH/, /RAMP SLOPE/, /^SLOPE/,
  /^[A-Z]-[A-Z0-9]{2,4}-\d+$/, // partition/wall tags like A-CB0-08
];

/** rotated (vertical) text — schedules and margin notes, never plan labels */
const isVerticalLine = (l: TextLine) => l.text.length > 2 && (l.y1 - l.y0) > (l.x1 - l.x0);

type Extracted = {
  kind: "CAMERA" | "ROOM" | "ZONE";
  label: string;
  code?: string;
  meta?: Record<string, unknown>;
  x: number;
  y: number;
  w: number;
  h: number;
};

function isZoneLabel(text: string): boolean {
  const t = text.trim();
  if (ZONE_KEEP_SHORT.has(t)) return true;
  if (t.length < 3 || t.length > 48) return false;
  if (ZONE_STOPWORDS.has(t)) return false;
  if (CAM_RE.test(t) || RES_RE.test(t) || CODE_RE.test(t)) return false;
  if (/^\d[\d\s./-]*$/.test(t)) return false; // pure numbers (stalls, dims)
  if (!/[A-Z]{3}/.test(t)) return false;
  if (!/^[A-Z0-9 .,'()°&+\/:%-]+$/.test(t)) return false;
  if (ZONE_STOP_PATTERNS.some((re) => re.test(t))) return false;
  return true;
}

/** Merge vertically-stacked label lines ("GAS" + "ROOM", name + code, name + "(2-8°c)"). */
function mergeLabelLines(lines: TextLine[]): TextLine[] {
  const sorted = [...lines].sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  const used = new Array(sorted.length).fill(false);
  const merged: TextLine[] = [];
  for (let i = 0; i < sorted.length; i++) {
    if (used[i]) continue;
    const cur = { ...sorted[i] };
    used[i] = true;
    let extended = true;
    while (extended) {
      extended = false;
      const lineH = cur.y1 - cur.y0;
      const cx = (cur.x0 + cur.x1) / 2;
      for (let k = 0; k < sorted.length; k++) {
        if (used[k]) continue;
        const nxt = sorted[k];
        const nCx = (nxt.x0 + nxt.x1) / 2;
        const vGap = nxt.y0 - cur.y1;
        if (vGap < -2 || vGap > lineH * 1.35) continue;
        const maxW = Math.max(cur.x1 - cur.x0, nxt.x1 - nxt.x0);
        if (Math.abs(nCx - cx) > maxW * 0.6) continue;
        cur.text = `${cur.text} ${nxt.text}`.replace(/\s+/g, " ").trim();
        cur.x0 = Math.min(cur.x0, nxt.x0);
        cur.x1 = Math.max(cur.x1, nxt.x1);
        cur.y1 = Math.max(cur.y1, nxt.y1);
        used[k] = true;
        extended = true;
        break;
      }
    }
    merged.push(cur);
  }
  return merged;
}

/** Normalized rects of device-label boxes (label + spec-tag rows) — these carry
 *  red borders on the drawing and must be excluded from coverage-mask extraction. */
function collectLabelRects(page: PageText): { x0: number; y0: number; x1: number; y1: number }[] {
  const { width: W, height: H } = page;
  const pad = 3; // points
  const rects: { x0: number; y0: number; x1: number; y1: number }[] = [];
  for (const line of page.lines) {
    const t = line.text.trim();
    const isCam = CAM_RE.test(t) || /^\s*CAM\s*[-–]?\s*\d{1,3}\s*$/.test(t);
    const isTag = RES_RE.test(t);
    const isTagCell = /^\d+(\.\d+)?M$/.test(t) || /^[CW]$/.test(t);
    if (!isCam && !isTag && !isTagCell) continue;
    rects.push({
      x0: Math.max(0, (line.x0 - pad) / W),
      y0: Math.max(0, (line.y0 - pad) / H),
      x1: Math.min(1, (line.x1 + pad) / W),
      y1: Math.min(1, (line.y1 + pad) / H),
    });
  }
  return rects;
}

function extractPageElements(
  page: PageText,
  maskBuild: Awaited<ReturnType<typeof buildMasks>>,
  raw: RawImage,
  labelRects: { x0: number; y0: number; x1: number; y1: number }[]
): { items: Extracted[]; camPrefix: string | null } {
  const { width: W, height: H } = page;
  const inDrawing = (l: TextLine) => l.x0 / W < ANALYSIS_X_MAX;
  const lines = page.lines.filter(inDrawing);
  // label/tag boxes in image pixels — excluded when hunting for symbol glyphs
  const sx = raw.width / W;
  const sy = raw.height / H;
  const labelRectsPx = labelRects.map((r) => ({
    x0: r.x0 * raw.width,
    y0: r.y0 * raw.height,
    x1: r.x1 * raw.width,
    y1: r.y1 * raw.height,
  }));

  // some sheets letter-space the floor prefix ("L 03   CAM - 07") beyond the
  // clustering gap — stitch prefix fragments onto adjacent bare CAM lines
  const PREFIX_FRAG = /^(?:BS|B|GF|MF|L)\s?-?\s?\d{0,2}$/;
  for (const bare of lines) {
    if (!/^\s*CAM\s*[-–]?\s*\d{1,3}\s*$/.test(bare.text)) continue;
    const pre = lines.find(
      (p) =>
        p !== bare &&
        PREFIX_FRAG.test(p.text.trim()) &&
        Math.abs(p.y0 - bare.y0) <= 2.2 &&
        bare.x0 - p.x1 >= -1 &&
        bare.x0 - p.x1 <= 22
    );
    if (pre) {
      bare.text = `${pre.text.trim()} ${bare.text.trim()}`;
      bare.x0 = Math.min(bare.x0, pre.x0);
      pre.text = "";
    }
  }

  const items: Extracted[] = [];
  const camLines: { line: TextLine; prefix: string; num: string }[] = [];
  const bareCamLines: { line: TextLine; num: string }[] = [];
  const tagLines: TextLine[] = [];
  const labelCands: TextLine[] = [];
  const prefixVotes = new Map<string, number>();

  for (const line of lines) {
    const bare = line.text.match(/^\s*CAM\s*[-–]?\s*(\d{1,3})\s*$/);
    if (bare) {
      bareCamLines.push({ line, num: bare[1] });
      continue;
    }
    const cam = line.text.match(CAM_RE);
    if (cam) {
      const prefix = cam[1].replace(/[\s.]+/g, "").toUpperCase();
      camLines.push({ line, prefix, num: cam[2] });
      prefixVotes.set(prefix, (prefixVotes.get(prefix) ?? 0) + 1);
      continue;
    }
    if (RES_RE.test(line.text)) {
      tagLines.push(line);
      continue;
    }
    if (isVerticalLine(line)) continue; // rotated margin text never names areas
    if (isZoneLabel(line.text) || CODE_RE.test(line.text.trim())) labelCands.push(line);
  }

  const camPrefix =
    [...prefixVotes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  // labels whose floor prefix landed on a separate text line
  if (camPrefix) {
    for (const b of bareCamLines) camLines.push({ line: b.line, prefix: camPrefix, num: b.num });
  }

  // cameras + nearest tag line below. Labels can appear MORE than once on a
  // sheet (rotated schedule strips duplicate every camera number) — for each
  // label keep the instance that has an actual symbol glyph next to it.
  const byLabel = new Map<string, { line: TextLine; prefix: string; num: string }[]>();
  for (const cl of camLines) {
    const label = `${cl.prefix} CAM-${cl.num.padStart(2, "0")}`;
    if (!byLabel.has(label)) byLabel.set(label, []);
    byLabel.get(label)!.push(cl);
  }
  for (const [label, candidates] of byLabel) {
    let line = candidates[0].line;
    let sym: ReturnType<typeof locateCameraSymbol> = null;
    for (const cand of candidates) {
      const px = { x0: cand.line.x0 * sx, y0: cand.line.y0 * sy, x1: cand.line.x1 * sx, y1: cand.line.y1 * sy };
      const s = locateCameraSymbol(raw, px, labelRectsPx);
      if (s) {
        line = cand.line;
        sym = s;
        break;
      }
    }
    let meta: Record<string, unknown> = {};
    // nearest spec-tag row in any direction (labels can be rotated)
    let best: TextLine | null = null;
    let bestD = 45;
    for (const tag of tagLines) {
      const ddx = Math.max(tag.x0 - line.x1, line.x0 - tag.x1, 0);
      const ddy = Math.max(tag.y0 - line.y1, line.y0 - tag.y1, 0);
      const d = Math.hypot(ddx, ddy);
      if (d < bestD) {
        bestD = d;
        best = tag;
      }
    }
    if (best) {
      // the spec tag row is often split into separate table cells
      // ("1920 X1080" | "3M" | "C") — merge every cell on the same band
      const bandMates = lines.filter(
        (l) =>
          l !== best &&
          l !== line &&
          l.y0 < best.y1 + 2 &&
          l.y1 > best.y0 - 2 &&
          l.x0 > line.x0 - 12 &&
          l.x0 < line.x1 + 90 &&
          l.text.length <= 12
      );
      const combined = [best.text, ...bandMates.map((b) => b.text)].join(" ");
      const res = combined.match(RES_RE);
      const height = combined.match(/(\d+(?:\.\d+)?)\s*M\b/i);
      const mount = combined.match(/\b([CW])\b/);
      meta = {
        res: res ? `${res[1]}×${res[2]}` : undefined,
        resW: res ? parseInt(res[1], 10) : undefined,
        resH: res ? parseInt(res[2], 10) : undefined,
        heightM: height ? parseFloat(height[1]) : undefined,
        mount: mount ? (mount[1] === "W" ? "Wall" : "Ceiling") : undefined,
      };
    }
    // marker position: the located symbol glyph, else the label itself
    let x: number, y: number, w: number, h: number;
    if (sym) {
      x = sym.x0 / raw.width;
      y = sym.y0 / raw.height;
      w = (sym.x1 - sym.x0) / raw.width;
      h = (sym.y1 - sym.y0) / raw.height;
    } else {
      x = line.x0 / W;
      y = line.y0 / H;
      w = (line.x1 - line.x0) / W;
      h = (line.y1 - line.y0) / H;
    }
    meta.level = sampleLevel(maskBuild, x + w / 2, y + h / 2);
    meta.snapped = !!sym;
    items.push({ kind: "CAMERA", label, meta, x, y, w, h });
  }

  // rooms & zones from merged label lines
  const labelCount = new Map<string, number>();
  for (const m of mergeLabelLines(labelCands)) {
    const codeMatch = m.text.match(/\b(\d{2}-\d{2}-\d{3})\b/);
    let label = m.text.replace(/\b\d{2}-\d{2}-\d{3}\b/, "").replace(/\s+/g, " ").trim();
    if (!label && codeMatch) label = `Room ${codeMatch[1]}`;
    if (!label) continue;
    if (!codeMatch && !isZoneLabel(label)) continue;
    const norm = label.toUpperCase();
    const n = (labelCount.get(norm) ?? 0) + 1;
    labelCount.set(norm, n);
    if (n > 3) continue; // repeated furniture-style labels
    items.push({
      kind: codeMatch ? "ROOM" : "ZONE",
      label,
      code: codeMatch?.[1],
      x: m.x0 / W,
      y: m.y0 / H,
      w: (m.x1 - m.x0) / W,
      h: (m.y1 - m.y0) / H,
    });
  }

  return { items, camPrefix };
}

export async function ingestPdf(buffer: Buffer, filename: string): Promise<IngestResult> {
  const sha256 = createHash("sha256").update(buffer).digest("hex");
  const existing = await db.document.findUnique({
    where: { sha256 },
    include: { pages: true },
  });
  if (existing) {
    return {
      documentId: existing.id,
      filename: existing.filename,
      pageCount: existing.pageCount,
      reused: true,
      validation: {
        format: true,
        pages: existing.pageCount,
        textLayer: true,
        convention: true,
        titleBlock: true,
      },
    };
  }

  const doc = await db.document.create({
    data: { filename, sha256, pageCount: 0 },
  });
  const uploadDir = path.join(STORAGE, "uploads");
  fs.mkdirSync(uploadDir, { recursive: true });
  const pdfPath = path.join(uploadDir, `${doc.id}.pdf`);
  fs.writeFileSync(pdfPath, buffer);

  const pageCount = await pdfPageCount(pdfPath);
  const xml = await extractBboxLayout(pdfPath);
  const textPages = parseBboxPages(xml);
  const pagesDirAbs = path.join(STORAGE, "pages", doc.id);
  const pagesDirRel = path.join("pages", doc.id);

  let totalLines = 0;
  let conventionPages = 0;

  for (let n = 1; n <= pageCount; n++) {
    const imageAbs = await renderPage(pdfPath, n, pagesDirAbs, `p${n}`, 200);
    await renderPage(pdfPath, n, pagesDirAbs, `p${n}-thumb`, 30);
    const pageText = textPages[n - 1] ?? { width: 1191, height: 842, lines: [] };
    const labelRects = collectLabelRects(pageText);
    const raw = await loadRaw(imageAbs);
    const maskBuild = await buildMasks(
      imageAbs,
      pagesDirAbs,
      `p${n}`,
      pagesDirRel,
      labelRects,
      raw
    );
    const levels = Object.keys(maskBuild.masks).length;
    if (levels >= 2) conventionPages++;

    totalLines += pageText.lines.length;
    const { items, camPrefix } = extractPageElements(pageText, maskBuild, raw, labelRects);
    const floorLabel =
      (camPrefix && FLOOR_LABELS[camPrefix]) ||
      (camPrefix ? `Sheet ${camPrefix}` : `Sheet ${n}`);

    const meta = await import("sharp").then((s) =>
      s.default(imageAbs).metadata()
    );

    // real per-sheet stats for analytics widgets
    const stats = {
      cameras: 0,
      rooms: 0,
      zones: 0,
      byLevel: {} as Record<string, number>,
      resolutions: {} as Record<string, number>,
      mounts: {} as Record<string, number>,
      heights: {} as Record<string, number>,
    };
    for (const it of items) {
      if (it.kind === "CAMERA") {
        stats.cameras++;
        const m = (it.meta ?? {}) as Record<string, unknown>;
        const lvl = ((m.level as string) ?? "UNASSIGNED").toUpperCase();
        stats.byLevel[lvl] = (stats.byLevel[lvl] ?? 0) + 1;
        if (m.res) stats.resolutions[m.res as string] = (stats.resolutions[m.res as string] ?? 0) + 1;
        if (m.mount) stats.mounts[m.mount as string] = (stats.mounts[m.mount as string] ?? 0) + 1;
        if (m.heightM != null) {
          const h = `${m.heightM} m`;
          stats.heights[h] = (stats.heights[h] ?? 0) + 1;
        }
      } else if (it.kind === "ROOM") stats.rooms++;
      else stats.zones++;
    }

    const page = await db.drawingPage.create({
      data: {
        documentId: doc.id,
        pageNo: n,
        floorLabel,
        camPrefix,
        width: meta.width ?? 3308,
        height: meta.height ?? 2339,
        imagePath: path.join(pagesDirRel, `p${n}.png`),
        thumbPath: path.join(pagesDirRel, `p${n}-thumb.png`),
        masksJson: JSON.stringify(maskBuild.masks),
        statsJson: JSON.stringify(stats),
      },
    });
    if (items.length) {
      await db.extractedItem.createMany({
        data: items.map((it) => ({
          pageId: page.id,
          kind: it.kind,
          label: it.label,
          code: it.code ?? null,
          metaJson: it.meta ? JSON.stringify(it.meta) : null,
          x: it.x,
          y: it.y,
          w: it.w,
          h: it.h,
        })),
      });
    }
  }

  await db.document.update({ where: { id: doc.id }, data: { pageCount } });

  return {
    documentId: doc.id,
    filename,
    pageCount,
    reused: false,
    validation: {
      format: true,
      pages: pageCount,
      textLayer: totalLines > 40,
      convention: conventionPages >= 1,
      titleBlock: /MCC ENTITY ID|DRAWING TITLE/i.test(xml),
    },
  };
}

export async function ingestFromFile(filePath: string): Promise<IngestResult> {
  const buffer = fs.readFileSync(filePath);
  return ingestPdf(buffer, path.basename(filePath));
}
