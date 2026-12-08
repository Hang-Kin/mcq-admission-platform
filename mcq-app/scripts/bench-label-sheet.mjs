/**
 * Synthetic label-sheet benchmark. No database and no real students.
 * Run from mcq-app: node scripts/bench-label-sheet.mjs
 */
import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { register } from "node:module";
import { PDFDict, PDFDocument, PDFName, PDFRawStream } from "pdf-lib";

register("../lib/preferences/node-register.mjs", import.meta.url);

const { buildQrSheetPdf, QR_FONT_FILE, QR_FALLBACK_FONT_FILE } = await import("../app/admin/exams/qrPdf.ts");

const fontBytes = new Uint8Array(
  readFileSync(new URL("../assets/fonts/" + QR_FONT_FILE, import.meta.url)),
);
const fallbackFontBytes = new Uint8Array(
  readFileSync(new URL("../assets/fonts/" + QR_FALLBACK_FONT_FILE, import.meta.url)),
);

const surnames = ["CHAN", "CHEUNG", "WONG", "LEE", "NG", "LAM", "HO", "MA", "TANG", "AU YEUNG", "SITU", "CHOW"];
const given = [
  "TAI MAN",
  "SIU MING",
  "KA YAN",
  "WING SUM",
  "ALEXANDRA CHRISTOPHER JONATHAN MONTGOMERY",
  "HOI LAM",
  "TSZ CHING",
];
const zh = ["陳大文", "張小明", "黃嘉欣", "李詠琴", "吳穎琛", "林凱琳", "何芷晴", "馬家俊", "鄧詠詩", "歐陽嘉寶", "司徒文軒", "周樂怡", "彧喆嬡堃", "𠜎", "㗎", "錢莀", "王大为", "吳凱彦", "陳为文彦"];

function student(index) {
  const number = String(1000 + (index % 9000)).padStart(4, "0").slice(-4);
  return {
    id: `s${index}`,
    englishName:
      index % 17 === 0
        ? "Alexandra Christopher Jonathan Montgomery-Worthington the Third of Hong Kong"
        : `${surnames[index % surnames.length]} ${given[index % given.length]}`,
    chineseName: zh[index % zh.length] + (index % 11 === 0 ? "非常非常長的中文名字" : ""),
    applicationNumber: number,
    level: ["S1", "S2", "S3", "S4", "S5", "S6"][index % 6],
    qrUrl: `EN: NAME ${index}\nZH: ${zh[index % zh.length]}\nNO: ${number}`,
    copies: 6,
  };
}

function countImages(pdf) {
  let count = 0;
  for (const [, object] of pdf.context.enumerateIndirectObjects()) {
    const dict = object instanceof PDFRawStream ? object.dict : object instanceof PDFDict ? object : null;
    if (!dict) continue;
    const subtype = dict.get(PDFName.of("Subtype"));
    if (subtype && String(subtype) === "/Image") count += 1;
  }
  return count;
}

async function run(count) {
  const students = Array.from({ length: count }, (_, index) => student(index));
  const started = performance.now();
  const bytes = await buildQrSheetPdf({
    fontBytes,
    fallbackFontBytes,
    students,
    startEachStudentInNewColumn: true,
  });
  const ms = Math.round(performance.now() - started);
  const loaded = await PDFDocument.load(bytes);
  const mem = process.memoryUsage();
  console.log(
    JSON.stringify({
      students: count,
      pages: loaded.getPageCount(),
      bytes: bytes.length,
      mb: Number((bytes.length / 1024 / 1024).toFixed(2)),
      images: countImages(loaded),
      ms,
      rssMb: Number((mem.rss / 1024 / 1024).toFixed(1)),
      heapMb: Number((mem.heapUsed / 1024 / 1024).toFixed(1)),
    }),
  );
}

console.log(
  JSON.stringify({
    primaryFont: QR_FONT_FILE,
    primaryBytes: fontBytes.length,
    fallbackFont: QR_FALLBACK_FONT_FILE,
    fallbackBytes: fallbackFontBytes.length,
  }),
);

const only = process.argv[2];
const counts = only ? [Number(only)] : [10, 50, 400];
for (const count of counts) {
  await run(count);
}
