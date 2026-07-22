import sharp from "sharp";
import fs from "fs";
import path from "path";

export type MaskLevel = "IDENTIFICATION" | "RECOGNITION" | "DETECTION" | "CLIENT";

const TINT: Record<MaskLevel, [number, number, number]> = {
  IDENTIFICATION: [225, 29, 72],
  RECOGNITION: [22, 163, 74],
  DETECTION: [37, 99, 235],
  CLIENT: [202, 138, 4],
};

export type MaskInfo = { path: string; cells: number; pct: number };
export type MaskBuild = {
  masks: Partial<Record<MaskLevel, MaskInfo>>;
  grids: Record<MaskLevel, Uint8Array>;
  gw: number;
  gh: number;
};

export type RawImage = { data: Buffer; width: number; height: number; channels: number };

export async function loadRaw(imagePath: string): Promise<RawImage> {
  const { data, info } = await sharp(imagePath).raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, channels: info.channels };
}

/**
 * Locate the actual camera SYMBOL near its text label. Camera glyphs are small
 * SOLID colored shapes, while coverage hatches are thin lines and label boxes
 * are thin borders — so "dense colored 8px blocks" isolates the symbol. The
 * nearest solid blob to the label box wins (labels sit beside their symbol).
 */
export function locateCameraSymbol(
  raw: RawImage,
  label: { x0: number; y0: number; x1: number; y1: number },
  excludePx: { x0: number; y0: number; x1: number; y1: number }[]
): { x0: number; y0: number; x1: number; y1: number } | null {
  const B = 8;
  const R = 110;
  const { data, width: W, height: H, channels: C } = raw;
  const xLimitPx = Math.floor(W * ANALYSIS_X_MAX);
  const wx0 = Math.max(0, Math.floor(label.x0 - R));
  const wy0 = Math.max(0, Math.floor(label.y0 - R));
  const wx1 = Math.min(xLimitPx, Math.ceil(label.x1 + R));
  const wy1 = Math.min(H, Math.ceil(label.y1 + R));
  const gw = Math.ceil((wx1 - wx0) / B);
  const gh = Math.ceil((wy1 - wy0) / B);
  if (gw <= 1 || gh <= 1) return null;

  // strict inside-test: camera glyphs frequently hug the label/tag boxes, so
  // any padding here would swallow them
  const inExclude = (px: number, py: number) =>
    excludePx.some((r) => px >= r.x0 && px <= r.x1 && py >= r.y0 && py <= r.y1);

  // colored-ink count per 8px block
  const counts = new Uint16Array(gw * gh);
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      const px0 = wx0 + gx * B;
      const py0 = wy0 + gy * B;
      if (inExclude(px0 + B / 2, py0 + B / 2)) continue;
      let cnt = 0;
      const yMax = Math.min(py0 + B, H);
      const xMax = Math.min(px0 + B, W);
      for (let y = py0; y < yMax; y++) {
        const row = y * W * C;
        for (let x = px0; x < xMax; x++) {
          const o = row + x * C;
          const r = data[o];
          const g = data[o + 1];
          const b = data[o + 2];
          const mx = Math.max(r, g, b);
          const mn = Math.min(r, g, b);
          if (mx - mn > 45 && mx > 90) cnt++;
        }
      }
      counts[gy * gw + gx] = cnt;
    }
  }

  const findNearest = (
    need: number,
    minBlocks: number,
    maxBlocks: number,
    minTotalPx: number,
    maxDist: number,
    maxSpanBlocks = Infinity
  ) => {
    const on = new Uint8Array(gw * gh);
    for (let i = 0; i < counts.length; i++) if (counts[i] >= need) on[i] = 1;
    const seen = new Uint8Array(gw * gh);
    let best: { d: number; x0: number; y0: number; x1: number; y1: number } | null = null;
    for (let i = 0; i < on.length; i++) {
      if (!on[i] || seen[i]) continue;
      const stack = [i];
      seen[i] = 1;
      let n = 0, total = 0, bx0 = Infinity, by0 = Infinity, bx1 = -1, by1 = -1;
      while (stack.length) {
        const c = stack.pop()!;
        n++;
        total += counts[c];
        const cy = (c / gw) | 0;
        const cx = c % gw;
        if (cx < bx0) bx0 = cx;
        if (cy < by0) by0 = cy;
        if (cx > bx1) bx1 = cx;
        if (cy > by1) by1 = cy;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
          const jj = ny * gw + nx;
          if (on[jj] && !seen[jj]) {
            seen[jj] = 1;
            stack.push(jj);
          }
        }
      }
      if (n < minBlocks || n > maxBlocks || total < minTotalPx) continue;
      if (bx1 - bx0 + 1 > maxSpanBlocks || by1 - by0 + 1 > maxSpanBlocks) continue;
      const px0 = wx0 + bx0 * B;
      const py0 = wy0 + by0 * B;
      const px1 = wx0 + (bx1 + 1) * B;
      const py1 = wy0 + (by1 + 1) * B;
      const ccx = (px0 + px1) / 2;
      const ccy = (py0 + py1) / 2;
      const ddx = Math.max(label.x0 - ccx, 0, ccx - label.x1);
      const ddy = Math.max(label.y0 - ccy, 0, ccy - label.y1);
      const d = Math.hypot(ddx, ddy);
      if (d > maxDist) continue;
      if (!best || d < best.d) best = { d, x0: px0, y0: py0, x1: px1, y1: py1 };
    }
    return best;
  };

  // cascade: solid glyphs (filled bullets/domes) → medium glyphs (dome with a
  // small solid dot) → thin outline glyphs. Hatch lines stay below the per-block
  // density thresholds; span caps stop blobs that merge into hatched zones.
  const best =
    findNearest(40, 1, 80, 40, 130) ??
    findNearest(26, 1, 12, 50, 110, 5) ??
    findNearest(15, 1, 14, 55, 95, 6);
  if (!best) return null;
  return { x0: best.x0, y0: best.y0, x1: best.x1, y1: best.y1 };
}

/** Fraction of the sheet width occupied by the drawing area (title block excluded). */
export const ANALYSIS_X_MAX = 0.845;

const CELL = 16;

/**
 * Derive per-coverage-level overlay masks from the drawing's own colour
 * convention (MCC GS-28): identification red, recognition green, detection
 * blue, client-requirement yellow. Hatch pixels are accumulated on a coarse
 * grid, de-speckled, then rendered as soft translucent fills.
 */
export async function buildMasks(
  imagePath: string,
  outDir: string,
  baseName: string,
  storageRelDir: string,
  /** normalized rects (device-label boxes etc.) whose pixels must not count as coverage */
  excludeRects: { x0: number; y0: number; x1: number; y1: number }[] = [],
  preRaw?: RawImage
): Promise<MaskBuild> {
  const { data, width: W, height: H, channels } = preRaw ?? (await loadRaw(imagePath));
  const gw = Math.ceil(W / CELL);
  const gh = Math.ceil(H / CELL);
  const xLimit = Math.floor(W * ANALYSIS_X_MAX);

  // per-cell exclusion bitmap (camera-label boxes have red borders that would
  // otherwise pollute the identification mask)
  const excluded = new Uint8Array(gw * gh);
  for (const r of excludeRects) {
    const gx0 = Math.max(0, Math.floor((r.x0 * W) / CELL));
    const gy0 = Math.max(0, Math.floor((r.y0 * H) / CELL));
    const gx1 = Math.min(gw - 1, Math.ceil((r.x1 * W) / CELL));
    const gy1 = Math.min(gh - 1, Math.ceil((r.y1 * H) / CELL));
    for (let gy = gy0; gy <= gy1; gy++)
      for (let gx = gx0; gx <= gx1; gx++) excluded[gy * gw + gx] = 1;
  }

  const counts: Record<MaskLevel, Uint16Array> = {
    IDENTIFICATION: new Uint16Array(gw * gh),
    RECOGNITION: new Uint16Array(gw * gh),
    DETECTION: new Uint16Array(gw * gh),
    CLIENT: new Uint16Array(gw * gh),
  };

  for (let y = 0; y < H; y++) {
    const rowOff = y * W * channels;
    const gy = (y / CELL) | 0;
    for (let x = 0; x < xLimit; x++) {
      const o = rowOff + x * channels;
      const r = data[o];
      const g = data[o + 1];
      const b = data[o + 2];
      // fast reject: near-white / near-black pixels dominate
      if ((r > 210 && g > 210 && b > 210) || (r < 60 && g < 60 && b < 60)) continue;
      const idx = gy * gw + ((x / CELL) | 0);
      if (g > 115 && g - r > 30 && g - b > 30) counts.RECOGNITION[idx]++;
      else if (b > 125 && b - r > 30 && b - g > 30) counts.DETECTION[idx]++;
      else if (r > 150 && r - g > 60 && r - b > 60) counts.IDENTIFICATION[idx]++;
      else if (r > 165 && g > 145 && b < 120 && r - b > 60) counts.CLIENT[idx]++;
    }
  }

  const grids = {} as Record<MaskLevel, Uint8Array>;
  const masks: Partial<Record<MaskLevel, MaskInfo>> = {};
  fs.mkdirSync(outDir, { recursive: true });
  const totalCells = gw * gh;

  for (const level of Object.keys(counts) as MaskLevel[]) {
    const on = new Uint8Array(gw * gh);
    const cnt = counts[level];
    // camera-label boxes have thin red borders — demand denser evidence for red
    const need = level === "IDENTIFICATION" ? 30 : 15;
    const minNb = level === "IDENTIFICATION" ? 2 : 1;
    for (let i = 0; i < cnt.length; i++) if (cnt[i] >= need && !excluded[i]) on[i] = 1;
    // de-speckle: keep a cell only if enough 8-neighbours are on
    const clean = new Uint8Array(gw * gh);
    let cells = 0;
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        const i = gy * gw + gx;
        if (!on[i]) continue;
        let nb = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const nx = gx + dx;
            const ny = gy + dy;
            if (nx >= 0 && ny >= 0 && nx < gw && ny < gh && on[ny * gw + nx]) nb++;
          }
        }
        if (nb >= minNb) {
          clean[i] = 1;
          cells++;
        }
      }
    }
    grids[level] = clean;
    if (cells < 4) continue;

    const [tr, tg, tb] = TINT[level];
    const rgba = Buffer.alloc(gw * gh * 4);
    for (let i = 0; i < clean.length; i++) {
      if (!clean[i]) continue;
      rgba[i * 4] = tr;
      rgba[i * 4 + 1] = tg;
      rgba[i * 4 + 2] = tb;
      rgba[i * 4 + 3] = 96;
    }
    const outFile = path.join(outDir, `${baseName}-mask-${level.toLowerCase()}.png`);
    await sharp(rgba, { raw: { width: gw, height: gh, channels: 4 } })
      .resize(W, H, { kernel: "cubic" })
      .png()
      .toFile(outFile);
    masks[level] = {
      path: path.join(storageRelDir, path.basename(outFile)),
      cells,
      pct: Math.round((cells / totalCells) * 1000) / 10,
    };
  }

  return { masks, grids, gw, gh };
}

/** Sample the coverage level around a normalized point — nearest zone wins. */
export function sampleLevel(
  build: MaskBuild,
  nx: number,
  ny: number
): MaskLevel | "UNASSIGNED" {
  const order: MaskLevel[] = ["IDENTIFICATION", "RECOGNITION", "DETECTION", "CLIENT"];
  const gx = Math.min(build.gw - 1, Math.max(0, Math.round(nx * build.gw)));
  const gy = Math.min(build.gh - 1, Math.max(0, Math.round(ny * build.gh)));
  for (let r = 0; r <= 6; r++) {
    for (const level of order) {
      const grid = build.grids[level];
      if (!grid) continue;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; // ring only
          const x = gx + dx;
          const y = gy + dy;
          if (x < 0 || y < 0 || x >= build.gw || y >= build.gh) continue;
          if (grid[y * build.gw + x]) return level;
        }
      }
    }
  }
  return "UNASSIGNED";
}
