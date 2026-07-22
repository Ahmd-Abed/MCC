import sharp from "sharp";
import path from "path";
import fs from "fs";
import { db, STORAGE } from "../lib/db";

const OUT = "/private/tmp/claude-501/-Volumes-Drive-Projects-Netways-MCC/d239754c-5694-403b-ad6c-7527a1fb7154/scratchpad/audit";

const LEVEL_COLOR: Record<string, string> = {
  IDENTIFICATION: "#e11d48",
  RECOGNITION: "#16a34a",
  DETECTION: "#2563eb",
  CLIENT: "#ca8a04",
  UNASSIGNED: "#475569",
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const pages = await db.drawingPage.findMany({ orderBy: { pageNo: "asc" } });
  for (const p0 of pages) {
    const imgMeta = await sharp(path.join(STORAGE, p0.imagePath)).metadata();
    const p = { ...p0, width: imgMeta.width ?? p0.width, height: imgMeta.height ?? p0.height };
    const items = await db.extractedItem.findMany({ where: { pageId: p.id } });
    const parts: string[] = [];
    let unsnapped = 0;
    for (const it of items) {
      const cx = (it.x + it.w / 2) * p.width;
      const cy = (it.y + it.h / 2) * p.height;
      if (it.kind === "CAMERA") {
        let meta: Record<string, unknown> = {};
        try { meta = JSON.parse(it.metaJson ?? "{}"); } catch {}
        const c = LEVEL_COLOR[((meta.level as string) ?? "UNASSIGNED").toUpperCase()] ?? "#475569";
        const num = it.label.match(/(\d+)$/)?.[1] ?? "";
        parts.push(`<circle cx="${cx}" cy="${cy}" r="15" fill="${c}" fill-opacity="0.9" stroke="white" stroke-width="4"/>`);
        parts.push(`<text x="${cx}" y="${cy + 6.5}" font-size="19" font-family="Arial" font-weight="bold" fill="white" text-anchor="middle">${num}</text>`);
        if (!meta.snapped) {
          unsnapped++;
          parts.push(`<circle cx="${cx}" cy="${cy}" r="26" fill="none" stroke="#ff00ff" stroke-width="4"/>`);
        }
      } else {
        const col = it.kind === "ROOM" ? "#0ea5e9" : "#a855f7";
        parts.push(
          `<rect x="${it.x * p.width}" y="${it.y * p.height}" width="${it.w * p.width}" height="${it.h * p.height}" fill="none" stroke="${col}" stroke-width="3"/>`
        );
      }
    }
    const svg = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${p.width}" height="${p.height}">${parts.join("")}</svg>`
    );
    const outFile = path.join(OUT, `p${String(p.pageNo).padStart(2, "0")}-${p.camPrefix}.png`);
    const full = await sharp(path.join(STORAGE, p.imagePath)).composite([{ input: svg }]).png().toBuffer();
    await sharp(full).resize(1760).png().toFile(outFile);
    const cams = items.filter((i) => i.kind === "CAMERA").length;
    console.log(
      `p${p.pageNo} ${p.camPrefix}: cams=${cams} (unsnapped=${unsnapped}) rooms=${items.filter((i) => i.kind === "ROOM").length} zones=${items.filter((i) => i.kind === "ZONE").length}`
    );
  }
  await db.$disconnect();
})();
