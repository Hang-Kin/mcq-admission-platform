import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import test from "node:test";
import { fileURLToPath } from "node:url";

import jsQR from "jsqr";
import { PDFDict, PDFDocument, PDFName, PDFRawStream, StandardFonts } from "pdf-lib";
import { PNG } from "pngjs";
import { create, toBuffer } from "qrcode";

import {
  layoutLabelSheet,
  mmToPt,
  PAGE_HEIGHT_MM,
  PAGE_WIDTH_MM,
  QR_SIZE_MM,
  type LabelStudent,
} from "./labelSheet.ts";
import { transferQrPayload } from "./transferQr.ts";
import {
  buildQrSheetPdf,
  fontRuns,
  missingGlyphs,
  QR_FALLBACK_FONT_FILE,
  QR_FONT_FILE,
  QrUnprintableNameError,
  type QrCard,
} from "./qrPdf.ts";

const fontBytes = new Uint8Array(
  readFileSync(fileURLToPath(new URL(`../../../assets/fonts/${QR_FONT_FILE}`, import.meta.url))),
);
const fallbackFontBytes = new Uint8Array(
  readFileSync(fileURLToPath(new URL(`../../../assets/fonts/${QR_FALLBACK_FONT_FILE}`, import.meta.url))),
);

function buildSheet(input: Omit<Parameters<typeof buildQrSheetPdf>[0], "fallbackFontBytes">) {
  return buildQrSheetPdf({ fallbackFontBytes, ...input });
}

const secretUrl = "https://qr-sheet-host.invalid/session/qr-secret-token-9f3a";
const longEnglishName =
  "Alexandra Christopher Jonathan Montgomery-Worthington the Third of Hong Kong";

function card(index: number, extra: Partial<QrCard> = {}): QrCard {
  return {
    name: index === 1 ? "José Chan" : `Student ${index}`,
    chineseName: "",
    applicationNumber: String(1000 + index),
    level: "Pre S1",
    url: secretUrl,
    ...extra,
  };
}

function countImages(pdf: PDFDocument): number {
  let count = 0;
  for (const [, object] of pdf.context.enumerateIndirectObjects()) {
    const dict = object instanceof PDFRawStream ? object.dict : object instanceof PDFDict ? object : null;
    if (!dict) continue;
    if (String(dict.get(PDFName.of("Subtype"))) === "/Image") count += 1;
  }
  return count;
}

async function embeddedQrText(pdf: Uint8Array): Promise<string[]> {
  const loaded = await PDFDocument.load(pdf);
  const found: string[] = [];
  for (const [, object] of loaded.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream)) continue;
    if (String(object.dict.get(PDFName.of("Subtype"))) !== "/Image") continue;
    const width = object.dict.lookup(PDFName.of("Width"));
    const height = object.dict.lookup(PDFName.of("Height"));
    const space = String(object.dict.get(PDFName.of("ColorSpace")));
    const w = Number(width);
    const h = Number(height);
    const raw = inflateSync(object.contents);
    const channels = space === "/DeviceGray" ? 1 : 3;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let index = 0; index < w * h; index += 1) {
      const source = index * channels;
      const value = raw[source] ?? 0;
      const red = channels === 1 ? value : (raw[source] ?? 0);
      const green = channels === 1 ? value : (raw[source + 1] ?? 0);
      const blue = channels === 1 ? value : (raw[source + 2] ?? 0);
      rgba[index * 4] = red;
      rgba[index * 4 + 1] = green;
      rgba[index * 4 + 2] = blue;
      rgba[index * 4 + 3] = 255;
    }
    const decoded = jsQR(rgba, w, h);
    if (decoded) found.push(decoded.data);
  }
  return found;
}

function stablePdf(pdf: Uint8Array): string {
  return Buffer.from(pdf).toString("latin1").replace(/\/ModDate \(D:[^)]+\)/g, "/ModDate (fixed)");
}

function darkPixelsInChineseBand(pdf: Uint8Array): number {
  const dir = mkdtempSync(join(tmpdir(), "label-paint-"));
  const file = join(dir, "sheet.pdf");
  writeFileSync(file, pdf);
  execFileSync("pdftoppm", ["-png", "-r", "144", "-f", "1", "-l", "1", file, join(dir, "page")]);
  const image = PNG.sync.read(readFileSync(join(dir, "page-1.png")));
  const scale = 144 / 25.4;
  const x0 = Math.round(12 * scale);
  const x1 = Math.round(60 * scale);
  const y0 = Math.round(31 * scale);
  const y1 = Math.round(41 * scale);
  let dark = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const index = (y * image.width + x) * 4;
      const red = image.data[index] ?? 255;
      const green = image.data[index + 1] ?? 255;
      const blue = image.data[index + 2] ?? 255;
      if (red < 80 && green < 80 && blue < 80) dark += 1;
    }
  }
  return dark;
}

function embeddedFontNames(pdf: PDFDocument): string[] {
  const names: string[] = [];
  for (const [, object] of pdf.context.enumerateIndirectObjects()) {
    const dict = object instanceof PDFRawStream ? object.dict : object instanceof PDFDict ? object : null;
    if (!dict) continue;
    const base = dict.get(PDFName.of("BaseFont"));
    if (base) names.push(String(base));
  }
  return names;
}

function hasFont(pdf: PDFDocument, fragment: string): boolean {
  return embeddedFontNames(pdf).some((name) => name.includes(fragment));
}

function pdfText(pdf: Uint8Array): string {
  const dir = mkdtempSync(join(tmpdir(), "label-text-"));
  const file = join(dir, "sheet.pdf");
  writeFileSync(file, pdf);
  return execFileSync("pdftotext", ["-enc", "UTF-8", file, "-"]).toString("utf8");
}

function pageContent(pdf: Uint8Array): string {
  const buf = Buffer.from(pdf);
  const src = buf.toString("latin1");
  const parts: string[] = [];
  const marker = /stream\r?\n/g;
  let match: RegExpExecArray | null;
  while ((match = marker.exec(src))) {
    const start = match.index + match[0].length;
    const end = src.indexOf("endstream", start);
    if (end < 0) break;
    let rawEnd = end;
    if (src[rawEnd - 1] === "\n") rawEnd -= 1;
    if (src[rawEnd - 1] === "\r") rawEnd -= 1;
    const raw = buf.subarray(start, rawEnd);
    let text = "";
    try {
      text = inflateSync(raw).toString("latin1");
    } catch {
      text = raw.toString("latin1");
    }
    if (text.includes("Tj") || text.includes(" rg") || text.includes(" Tm")) parts.push(text);
  }
  return parts.join("\n");
}

test("thirteen labels need two A4 pages and the link stays out of the text", async () => {
  const pdf = await buildSheet({
    fontBytes,
    cards: Array.from({ length: 13 }, (_, index) => card(index + 1)),
  });
  assert.equal(Buffer.from(pdf.subarray(0, 5)).toString(), "%PDF-");
  const bytes = Buffer.from(pdf);
  assert.equal(bytes.includes(Buffer.from("qr-sheet-host.invalid")), false);
  assert.equal(bytes.includes(Buffer.from("qr-secret-token-9f3a")), false);
  assert.equal(bytes.includes(Buffer.from("/session/")), false);
  const loaded = await PDFDocument.load(pdf);
  assert.equal(loaded.getPageCount(), 2);
  const page = loaded.getPage(0);
  const widthMm = (page.getWidth() * 25.4) / 72;
  const heightMm = (page.getHeight() * 25.4) / 72;
  assert.ok(Math.abs(widthMm - PAGE_WIDTH_MM) < 0.05, String(widthMm));
  assert.ok(Math.abs(heightMm - PAGE_HEIGHT_MM) < 0.05, String(heightMm));
  assert.equal(loaded.getTitle(), "QR codes");
});

function whiteBorderPixels(samples: Uint8Array, width: number, channels: number): number {
  const row = Math.floor(width / 2) * width * channels;
  let border = 0;
  while (border < width) {
    const index = row + border * channels;
    const red = samples[index] ?? 0;
    const green = channels === 1 ? red : (samples[index + 1] ?? 0);
    const blue = channels === 1 ? red : (samples[index + 2] ?? 0);
    if (red < 250 || green < 250 || blue < 250) break;
    border += 1;
  }
  return border;
}

test("the PDF draws a 28 mm QR and the quiet zone stays two modules", async () => {
  const pdf = await buildSheet({ fontBytes, cards: [card(1)] });
  const content = pageContent(pdf);
  const expectedPt = mmToPt(QR_SIZE_MM);
  const scales = [...content.matchAll(/([0-9.]+) 0 0 ([0-9.]+) 0 0 cm/g)].map((match) => ({
    width: Number(match[1]),
    height: Number(match[2]),
  }));
  assert.ok(
    scales.some((scale) => Math.abs(scale.width - expectedPt) < 0.05 && Math.abs(scale.height - expectedPt) < 0.05),
    JSON.stringify({ expectedPt, scales }),
  );

  const decoded = await embeddedQrText(pdf);
  assert.deepEqual(decoded, [secretUrl]);

  const loaded = await PDFDocument.load(pdf);
  let embedded: { width: number; samples: Uint8Array; channels: number } | null = null;
  for (const [, object] of loaded.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream)) continue;
    if (String(object.dict.get(PDFName.of("Subtype"))) !== "/Image") continue;
    const width = Number(object.dict.lookup(PDFName.of("Width")));
    const space = String(object.dict.get(PDFName.of("ColorSpace")));
    embedded = {
      width,
      samples: inflateSync(object.contents),
      channels: space === "/DeviceGray" ? 1 : 3,
    };
    break;
  }
  assert.ok(embedded);
  const modules = create(secretUrl, { errorCorrectionLevel: "M" }).modules.size;
  const border = whiteBorderPixels(embedded.samples, embedded.width, embedded.channels);
  const fraction = border / embedded.width;
  const twoModules = 2 / (modules + 4);
  assert.ok(Math.abs(fraction - twoModules) < 0.015, `${border}/${embedded.width} vs ${twoModules}`);

  const reference = PNG.sync.read(
    await toBuffer(secretUrl, { type: "png", errorCorrectionLevel: "M", margin: 2, width: 280 }),
  );
  const referenceBorder = whiteBorderPixels(reference.data, reference.width, 4);
  assert.ok(Math.abs(border / embedded.width - referenceBorder / reference.width) < 0.01);
});

test("twelve labels stay on one page", async () => {
  const pdf = await buildSheet({
    fontBytes,
    cards: Array.from({ length: 12 }, (_, index) => card(index + 1)),
  });
  const loaded = await PDFDocument.load(pdf);
  assert.equal(loaded.getPageCount(), 1);
});

test("the page draws the English name, the number, and the year level in Times", async () => {
  const pdf = await buildSheet({
    fontBytes,
    cards: [
      {
        name: "Ada Wong",
        chineseName: "陳大文",
        applicationNumber: "0101",
        level: "Pre S1",
        url: secretUrl,
      },
    ],
  });
  const content = pageContent(pdf);
  assert.equal(content.includes("Times-Roman"), true);
  assert.equal(content.includes("Times-Bold"), true);
  const blackRuns = content.match(/0 0 0 rg/g) ?? [];
  assert.ok(blackRuns.length >= 4);
  assert.equal(content.includes("<41646120576F6E67>"), true);
  assert.equal(content.includes("<30313031>"), true);
  assert.equal(content.includes("qr-sheet-host.invalid"), false);
  assert.equal(content.includes("/session/"), false);
});

test("drawn text sits on the layout baselines and left of the QR", async () => {
  const sample: LabelStudent = {
    id: "ada",
    englishName: "Ada Wong",
    chineseName: "陳大文",
    applicationNumber: "0101",
    level: "S3",
    qrUrl: secretUrl,
    copies: 1,
  };
  const pdfDoc = await PDFDocument.create();
  const { default: fontkit } = await import("@pdf-lib/fontkit");
  pdfDoc.registerFontkit({
    create(buffer: Uint8Array) {
      return fontkit.create(buffer) as never;
    },
  });
  const times = await pdfDoc.embedFont(StandardFonts.TimesRoman);
  const timesBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const noto = await pdfDoc.embedFont(fontBytes, { subset: false });
  const laid = layoutLabelSheet([sample], {
    skipFirst: 0,
    startEachStudentInNewColumn: false,
    cutGuides: false,
    measure: (text, font, size) => {
      const face = font === "noto" ? noto : font === "times-bold" ? timesBold : times;
      return face.widthOfTextAtSize(text, size);
    },
  });
  const label = laid.pages[0]?.labels[0];
  assert.ok(label);
  assert.equal(laid.overflowIds.length, 0);
  for (const line of label?.lines ?? []) {
    assert.ok(line.xMm + line.widthMm <= (label?.qr.xMm ?? 0) + 0.05, `${line.role} ${line.text}`);
  }
  const number = label?.lines.find((line) => line.role === "number");
  const level = label?.lines.find((line) => line.role === "level");
  assert.equal(number?.text, "0101");
  assert.equal(level?.text, "S3");
  assert.equal(level?.font, "times-bold");
  assert.ok((level?.sizePt ?? 0) >= (number?.sizePt ?? 0));

  const pdf = await buildSheet({ fontBytes, students: [sample] });
  const content = pageContent(pdf);
  const positions = [...content.matchAll(/1 0 0 1 ([0-9.]+) ([0-9.]+) Tm/g)].map((match) => ({
    x: Number(match[1]),
    y: Number(match[2]),
  }));
  const expectedX = mmToPt(number?.xMm ?? 0);
  const expectedY = mmToPt(PAGE_HEIGHT_MM) - mmToPt(number?.baselineFromTopMm ?? 0);
  const drawn = positions.find((point) => Math.abs(point.x - expectedX) < 0.05 && Math.abs(point.y - expectedY) < 0.05);
  assert.ok(drawn, JSON.stringify({ expectedX, expectedY, positions }));

  const empty = layoutLabelSheet([{ ...sample, chineseName: "" }], {
    skipFirst: 0,
    startEachStudentInNewColumn: false,
    cutGuides: false,
    measure: (text, font, size) => {
      const face = font === "noto" ? noto : font === "times-bold" ? timesBold : times;
      return face.widthOfTextAtSize(text, size);
    },
  });
  const emptyNumber = empty.pages[0]?.labels[0]?.lines.find((line) => line.role === "number");
  const emptyLevel = empty.pages[0]?.labels[0]?.lines.find((line) => line.role === "level");
  assert.equal(emptyNumber?.baselineFromTopMm, number?.baselineFromTopMm);
  assert.equal(emptyLevel?.baselineFromTopMm, level?.baselineFromTopMm);
});

test("a long English name and a long Chinese name stay out of the QR", async () => {
  const sample: LabelStudent = {
    id: "long",
    englishName: longEnglishName,
    chineseName: "歐陽非常非常長的中文名字用來檢查不會撞到二維碼",
    applicationNumber: "2408",
    level: "Pre S1",
    qrUrl: secretUrl,
    copies: 1,
  };
  const pdfDoc = await PDFDocument.create();
  const { default: fontkit } = await import("@pdf-lib/fontkit");
  pdfDoc.registerFontkit({
    create(buffer: Uint8Array) {
      return fontkit.create(buffer) as never;
    },
  });
  const times = await pdfDoc.embedFont(StandardFonts.TimesRoman);
  const timesBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const noto = await pdfDoc.embedFont(fontBytes, { subset: false });
  assert.equal(missingGlyphs(new Set(noto.getCharacterSet()), sample.chineseName), "");
  assert.equal(missingGlyphs(new Set(times.getCharacterSet()), longEnglishName), "");
  const laid = layoutLabelSheet([sample], {
    skipFirst: 0,
    startEachStudentInNewColumn: false,
    cutGuides: false,
    measure: (text, font, size) => {
      const face = font === "noto" ? noto : font === "times-bold" ? timesBold : times;
      return face.widthOfTextAtSize(text, size);
    },
  });
  const label = laid.pages[0]?.labels[0];
  assert.equal(laid.overflowIds.length, 0);
  const english = (label?.lines ?? []).filter((line) => line.role === "english").map((line) => line.text).join(" ");
  const chinese = (label?.lines ?? []).filter((line) => line.role === "chinese").map((line) => line.text).join("");
  assert.equal(english.includes("..."), false);
  assert.equal(english.replace(/\s+/g, ""), longEnglishName.replace(/\s+/g, ""));
  assert.equal(chinese, sample.chineseName);
  for (const line of label?.lines ?? []) {
    assert.ok(line.xMm + line.widthMm <= (label?.qr.xMm ?? 0) + 0.05);
    assert.ok(line.sizePt >= 8);
  }
  const built = await buildSheet({ fontBytes, students: [sample] });
  const loaded = await PDFDocument.load(built);
  assert.equal(loaded.getPageCount(), 1);
});

test("Traditional Chinese is drawn with the embedded Noto font", async () => {
  const sample: QrCard = {
    name: "Ada Wong",
    chineseName: "彧喆嬡堃",
    applicationNumber: "2408",
    level: "Pre S1",
    url: secretUrl,
  };
  const pdf = await PDFDocument.create();
  const { default: fontkit } = await import("@pdf-lib/fontkit");
  pdf.registerFontkit({
    create(buffer: Uint8Array) {
      return fontkit.create(buffer) as never;
    },
  });
  const noto = await pdf.embedFont(fontBytes, { subset: false });
  assert.equal(missingGlyphs(new Set(noto.getCharacterSet()), "彧喆嬡堃"), "");
  const built = await buildSheet({ fontBytes, cards: [sample] });
  const loaded = await PDFDocument.load(built);
  assert.equal(loaded.getPageCount(), 1);
  const content = pageContent(built);
  assert.equal(content.includes("Times-Roman"), true);
  assert.ok(content.length > 100);
});

test("cut guides are off unless asked for", async () => {
  const plain = await buildSheet({ fontBytes, cards: [card(1)] });
  const guided = await buildSheet({ fontBytes, cards: [card(1)], cutGuides: true });
  assert.equal(pageContent(plain).includes("[3 2]"), false);
  assert.equal(pageContent(guided).includes("[3 2]"), true);
});

test("a character the font lacks stops the sheet and names the student", async () => {
  const good = card(1, { name: "Ada Wong", chineseName: "陳大文", applicationNumber: "1001" });
  const bad = card(2, {
    name: "Bea 😀 Chan",
    chineseName: "嬡",
    applicationNumber: "2408",
  });
  await assert.rejects(
    () => buildSheet({ fontBytes, cards: [good, bad] }),
    (error: unknown) => {
      assert.ok(error instanceof QrUnprintableNameError);
      assert.match(error.message, /2408/);
      assert.match(error.message, /Bea/);
      assert.match(error.message, /😀/);
      assert.equal(error.message.includes("1001"), false);
      assert.equal(error.students.length, 1);
      assert.equal(error.students[0]?.applicationNumber, "2408");
      assert.equal(error.message.includes("WinAnsi cannot encode"), false);
      return true;
    },
  );
});

test("an English name Times cannot encode names the student", async () => {
  await assert.rejects(
    () =>
      buildSheet({
        fontBytes,
        cards: [card(1, { name: "Chan 李", chineseName: "嬡", applicationNumber: "2408" })],
      }),
    (error: unknown) => {
      assert.ok(error instanceof QrUnprintableNameError);
      assert.equal(error.name, "QrUnprintableNameError");
      assert.match(error.message, /2408/);
      assert.match(error.message, /Chan/);
      assert.match(error.message, /李/);
      assert.equal(error.message.includes("1001"), false);
      assert.equal(error.message.includes("WinAnsi cannot encode"), false);
      return true;
    },
  );
});

test("a character in neither font names the student", async () => {
  await assert.rejects(
    () =>
      buildSheet({
        fontBytes,
        cards: [card(1, { name: "Ada Wong", chineseName: "陳𠀀", applicationNumber: "1009" })],
      }),
    (error: unknown) => {
      assert.ok(error instanceof QrUnprintableNameError);
      assert.match(error.message, /1009/);
      assert.match(error.message, /Ada Wong/);
      assert.match(error.message, /𠀀/);
      assert.equal(error.message.includes("WinAnsi cannot encode"), false);
      return true;
    },
  );
});

test("transfer copies share one QR image and a second download matches", async () => {
  const students: LabelStudent[] = [1, 2].map((index) => ({
    id: `s${index}`,
    englishName: "CHAN TAI MAN",
    chineseName: index === 1 ? "陳大文" : "",
    applicationNumber: `100${index}`,
    level: "S1",
    qrUrl: `EN: CHAN TAI MAN\nZH: ${index === 1 ? "陳大文" : ""}\nNO: 100${index}`,
    copies: 6,
  }));
  const pdf = await buildSheet({
    fontBytes,
    students,
    startEachStudentInNewColumn: true,
  });
  const loaded = await PDFDocument.load(pdf);
  assert.equal(loaded.getPageCount(), 1);
  assert.equal(countImages(loaded), 2);
  const decoded = await embeddedQrText(pdf);
  assert.deepEqual(decoded.sort(), [
    "EN: CHAN TAI MAN\nZH: \nNO: 1002",
    "EN: CHAN TAI MAN\nZH: 陳大文\nNO: 1001",
  ]);
  const again = await buildSheet({
    fontBytes,
    students,
    startEachStudentInNewColumn: true,
  });
  assert.equal(stablePdf(pdf), stablePdf(again));
  assert.equal(Buffer.from(pdf).includes(Buffer.from("/session/")), false);
  assert.equal(decoded.join("").includes("http"), false);
});

test("a third transfer student starts the next page", async () => {
  const students: LabelStudent[] = [1, 2, 3].map((index) => ({
    id: `s${index}`,
    englishName: "CHAN TAI MAN",
    chineseName: "陳大文",
    applicationNumber: `100${index}`,
    level: "S3",
    qrUrl: `EN: CHAN TAI MAN\nZH: 陳大文\nNO: 100${index}`,
    copies: 6,
  }));
  const pdf = await buildSheet({
    fontBytes,
    students,
    startEachStudentInNewColumn: true,
  });
  const loaded = await PDFDocument.load(pdf);
  assert.equal(loaded.getPageCount(), 2);
  assert.equal(countImages(loaded), 3);
});

test("a rare Hong Kong character still paints on the label", async () => {
  const pdf = await buildSheet({
    fontBytes,
    cards: [
      card(1, {
        name: "Ada Wong",
        chineseName: "陳大文彧喆嬡堃𠜎㗎",
        applicationNumber: "0101",
      }),
    ],
  });
  const dark = darkPixelsInChineseBand(pdf);
  assert.ok(dark > 400, String(dark));
  const loaded = await PDFDocument.load(pdf);
  assert.equal(hasFont(loaded, "NotoSansHK"), true);
  assert.equal(hasFont(loaded, "NotoSansSC"), false);
});

test("a Chinese character the font lacks names the student", async () => {
  await assert.rejects(
    () =>
      buildSheet({
        fontBytes,
        cards: [card(1, { name: "Ada Wong", chineseName: "陳😀", applicationNumber: "1008" })],
      }),
    (error: unknown) => {
      assert.ok(error instanceof QrUnprintableNameError);
      assert.match(error.message, /1008/);
      assert.match(error.message, /Ada Wong/);
      assert.match(error.message, /😀/);
      assert.equal(error.message.includes("WinAnsi cannot encode"), false);
      return true;
    },
  );
});

test("a character in both fonts stays on the Hong Kong font", () => {
  const shared = "陳".codePointAt(0) ?? 0;
  const onlyFallback = "为".codePointAt(0) ?? 0;
  assert.deepEqual(fontRuns("陳为", new Set([shared]), new Set([shared, onlyFallback])), [
    { font: "primary", text: "陳" },
    { font: "fallback", text: "为" },
  ]);
});

test("莀, 为, and 彦 paint from the fallback and the QR keeps the original text", async () => {
  const rows = [
    { englishName: "QIAN CHEN", chineseName: "錢莀", applicationNumber: "6097" },
    { englishName: "WANG DAWEI", chineseName: "王大为", applicationNumber: "6518" },
    { englishName: "WU HOI YIN", chineseName: "吳凱彦", applicationNumber: "6546" },
  ];
  const students: LabelStudent[] = rows.map((row) => ({
    id: row.applicationNumber,
    englishName: row.englishName,
    chineseName: row.chineseName,
    applicationNumber: row.applicationNumber,
    level: "S3",
    qrUrl: transferQrPayload(row),
    copies: 1,
  }));
  for (const row of rows) {
    assert.equal(transferQrPayload(row).includes(row.chineseName), true);
  }
  const pdf = await buildSheet({ fontBytes, students });
  const decoded = await embeddedQrText(pdf);
  assert.deepEqual(
    decoded.sort(),
    students.map((student) => student.qrUrl).sort(),
  );
  const stored = decoded.join("\n");
  assert.equal(stored.includes("莀"), true);
  assert.equal(stored.includes("为"), true);
  assert.equal(stored.includes("彦"), true);
  assert.equal(stored.includes("為"), false);
  assert.equal(stored.includes("彥"), false);
  assert.ok(pdf.byteLength < fallbackFontBytes.byteLength, String(pdf.byteLength));
  const loadedFonts = await PDFDocument.load(pdf);
  assert.equal(hasFont(loadedFonts, "NotoSansSC"), true);

  const fallbackOnly = await buildSheet({
    fontBytes,
    cards: [card(1, { name: "QIAN CHEN", chineseName: "莀为彦", applicationNumber: "6097" })],
  });
  const empty = await buildSheet({
    fontBytes,
    cards: [card(1, { name: "QIAN CHEN", chineseName: "", applicationNumber: "6097" })],
  });
  const painted = darkPixelsInChineseBand(fallbackOnly);
  const blank = darkPixelsInChineseBand(empty);
  assert.ok(painted - blank > 200, `${painted} vs ${blank}`);
  const text = pdfText(fallbackOnly);
  assert.equal(text.includes("莀为彦"), true);
  assert.equal(text.includes("為"), false);
  assert.equal(text.includes("彥"), false);
});

test("a mixed Traditional and Simplified name is printed unchanged", async () => {
  const chineseName = "陳为文彦";
  const payload = transferQrPayload({
    englishName: "CHAN DAI MAN",
    chineseName,
    applicationNumber: "2408",
  });
  assert.equal(payload, "EN: CHAN DAI MAN\nZH: 陳为文彦\nNO: 2408");
  const pdf = await buildSheet({
    fontBytes,
    students: [
      {
        id: "mixed",
        englishName: "CHAN DAI MAN",
        chineseName,
        applicationNumber: "2408",
        level: "S1",
        qrUrl: payload,
        copies: 1,
      },
    ],
  });
  const decoded = await embeddedQrText(pdf);
  assert.deepEqual(decoded, [payload]);
  const text = pdfText(pdf);
  assert.equal(text.includes(chineseName), true);
  assert.equal(text.includes("為"), false);
  assert.equal(text.includes("彥"), false);
  const loaded = await PDFDocument.load(pdf);
  assert.equal(hasFont(loaded, "NotoSansHK"), true);
  assert.equal(hasFont(loaded, "NotoSansSC"), true);
  const painted = darkPixelsInChineseBand(pdf);
  assert.ok(painted > 200, String(painted));
});
