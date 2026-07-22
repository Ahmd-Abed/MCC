import { execFile } from "child_process";
import { promisify } from "util";
import fs from "fs";
import path from "path";

const execFileP = promisify(execFile);

const CANDIDATE_DIRS = ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"];

export function findBin(name: string): string {
  for (const dir of CANDIDATE_DIRS) {
    const p = path.join(dir, name);
    if (fs.existsSync(p)) return p;
  }
  return name; // fall back to PATH resolution
}

export async function run(bin: string, args: string[]) {
  return execFileP(findBin(bin), args, { maxBuffer: 128 * 1024 * 1024 });
}

export async function pdfPageCount(pdfPath: string): Promise<number> {
  const { stdout } = await run("pdfinfo", [pdfPath]);
  const m = stdout.match(/^Pages:\s+(\d+)/m);
  return m ? parseInt(m[1], 10) : 0;
}

/**
 * Render a single PDF page to PNG. pdftoppm pads the page suffix, so locate
 * the produced file by prefix instead of guessing the padding width.
 */
export async function renderPage(
  pdfPath: string,
  pageNo: number,
  outDir: string,
  baseName: string,
  dpi: number
): Promise<string> {
  fs.mkdirSync(outDir, { recursive: true });
  const prefix = path.join(outDir, baseName);
  await run("pdftoppm", ["-png", "-r", String(dpi), "-f", String(pageNo), "-l", String(pageNo), pdfPath, prefix]);
  const produced = fs
    .readdirSync(outDir)
    .filter((f) => f.startsWith(baseName + "-") && f.endsWith(".png"));
  if (produced.length === 0) throw new Error(`pdftoppm produced no output for page ${pageNo}`);
  const finalPath = path.join(outDir, `${baseName}.png`);
  fs.renameSync(path.join(outDir, produced[0]), finalPath);
  return finalPath;
}

/**
 * Extract the text layer with word bounding boxes as XHTML.
 * NOTE: word mode (-bbox), NOT -bbox-layout — the layout mode's flow
 * reconstruction reports corrupted coordinates for a subset of labels on
 * these CAD sheets, while raw word boxes match the rendered positions.
 */
export async function extractBboxLayout(pdfPath: string): Promise<string> {
  const { stdout } = await run("pdftotext", ["-bbox", pdfPath, "-"]);
  return stdout;
}

// ── XHTML parsing ─────────────────────────────────────────────────────────

export type TextLine = { text: string; x0: number; y0: number; x1: number; y1: number };
export type PageText = { width: number; height: number; lines: TextLine[] };

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&(#39|apos);/g, "'");

type Word = { text: string; x0: number; y0: number; x1: number; y1: number };

/** Build text lines from raw word boxes: same baseline, small horizontal gap. */
function clusterWords(words: Word[]): TextLine[] {
  const sorted = [...words].sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  const lines: TextLine[] = [];
  const used = new Array(sorted.length).fill(false);
  for (let i = 0; i < sorted.length; i++) {
    if (used[i]) continue;
    used[i] = true;
    const parts = [sorted[i]];
    const cur = { ...sorted[i] };
    let extended = true;
    while (extended) {
      extended = false;
      for (let k = 0; k < sorted.length; k++) {
        if (used[k]) continue;
        const w = sorted[k];
        const sameBaseline = Math.abs(w.y0 - cur.y0) <= 1.6 && Math.abs(w.y1 - cur.y1) <= 1.6;
        if (!sameBaseline) continue;
        const gap = w.x0 - cur.x1;
        if (gap < -1 || gap > 8) continue;
        parts.push(w);
        cur.x1 = Math.max(cur.x1, w.x1);
        cur.y0 = Math.min(cur.y0, w.y0);
        cur.y1 = Math.max(cur.y1, w.y1);
        used[k] = true;
        extended = true;
      }
    }
    const text = parts
      .sort((a, b) => a.x0 - b.x0)
      .map((p) => p.text)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    if (!text) continue;
    lines.push({ text, x0: parts[0].x0, y0: cur.y0, x1: cur.x1, y1: cur.y1 });
  }

  // second pass: rotated (vertical) labels fragment into stacked single words —
  // cluster them into columns and join in whichever reading order parses
  const singles = lines.filter(
    (l) => !l.text.includes(" ") && l.text.length <= 6 && (l.y1 - l.y0) > 0
  );
  const columnUsed = new Set<TextLine>();
  const isTallish = (l: TextLine) => l.y1 - l.y0 >= (l.x1 - l.x0) * 0.9;
  for (const seed of singles) {
    if (columnUsed.has(seed) || !isTallish(seed)) continue;
    const cx = (seed.x0 + seed.x1) / 2;
    const col = singles
      .filter((l) => !columnUsed.has(l) && Math.abs((l.x0 + l.x1) / 2 - cx) <= 2.5)
      .sort((a, b) => a.y0 - b.y0);
    if (col.length < 2) continue;
    // require the column to be contiguous (gaps ≤ 9pt)
    const chain: TextLine[] = [col[0]];
    for (let i = 1; i < col.length; i++) {
      if (col[i].y0 - chain[chain.length - 1].y1 <= 9) chain.push(col[i]);
      else if (chain.length >= 2) break;
      else chain.splice(0, chain.length, col[i]);
    }
    if (chain.length < 2) continue;
    const topDown = chain.map((c) => c.text).join(" ");
    const bottomUp = [...chain].reverse().map((c) => c.text).join(" ");
    const camRe = /\bCAM\s*-\s*\d{1,3}\b/;
    const resRe = /\d{3,4}\s*X\s*\d{3,4}/i;
    const pick = camRe.test(bottomUp) || resRe.test(bottomUp)
      ? bottomUp
      : camRe.test(topDown) || resRe.test(topDown)
        ? topDown
        : null;
    if (!pick) continue;
    chain.forEach((c) => columnUsed.add(c));
    lines.push({
      text: pick,
      x0: Math.min(...chain.map((c) => c.x0)),
      y0: chain[0].y0,
      x1: Math.max(...chain.map((c) => c.x1)),
      y1: chain[chain.length - 1].y1,
    });
  }
  return lines;
}

export function parseBboxPages(xml: string): PageText[] {
  const pages: PageText[] = [];
  const pageRe = /<page width="([\d.]+)" height="([\d.]+)">([\s\S]*?)<\/page>/g;
  let pm: RegExpExecArray | null;
  while ((pm = pageRe.exec(xml))) {
    const width = parseFloat(pm[1]);
    const height = parseFloat(pm[2]);
    const words: Word[] = [];
    const wordRe =
      /<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g;
    let wm: RegExpExecArray | null;
    while ((wm = wordRe.exec(pm[3]))) {
      const text = decode(wm[5]).trim();
      if (!text) continue;
      words.push({
        text,
        x0: parseFloat(wm[1]),
        y0: parseFloat(wm[2]),
        x1: parseFloat(wm[3]),
        y1: parseFloat(wm[4]),
      });
    }
    // pages with /Rotate 90: word coords are in rotated display space while the
    // page tags stay unrotated — detect and swap, or every position is off by √2
    let W = width;
    let H = height;
    const maxX = Math.max(0, ...words.map((w) => w.x1));
    const maxY = Math.max(0, ...words.map((w) => w.y1));
    if ((maxX > W * 1.02 || maxY > H * 1.02) && maxX <= height * 1.02 && maxY <= width * 1.02) {
      W = height;
      H = width;
    }
    pages.push({ width: W, height: H, lines: clusterWords(words) });
  }
  return pages;
}
