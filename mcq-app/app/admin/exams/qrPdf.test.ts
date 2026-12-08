import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { PDFDocument, StandardFonts } from "pdf-lib";

import {
  layoutLabelSheet,
  mmToPt,
  PAGE_HEIGHT_MM,
  PAGE_WIDTH_MM,
  type LabelStudent,
} from "./labelSheet.ts";
import {
  buildQrSheetPdf,
  missingGlyphs,
  QR_FONT_FILE,
  QrUnprintableNameError,
  type QrCard,
} from "./qrPdf.ts";

const fontBytes = new Uint8Array(
  readFileSync(fileURLToPath(new URL(`../../../assets/fonts/${QR_FONT_FILE}`, import.meta.url))),
);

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
  const pdf = await buildQrSheetPdf({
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

test("twelve labels stay on one page", async () => {
  const pdf = await buildQrSheetPdf({
    fontBytes,
    cards: Array.from({ length: 12 }, (_, index) => card(index + 1)),
  });
  const loaded = await PDFDocument.load(pdf);
  assert.equal(loaded.getPageCount(), 1);
});

test("the page draws the English name, the number, and the year level in Times", async () => {
  const pdf = await buildQrSheetPdf({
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

  const pdf = await buildQrSheetPdf({ fontBytes, students: [sample] });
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
  const built = await buildQrSheetPdf({ fontBytes, students: [sample] });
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
  const built = await buildQrSheetPdf({ fontBytes, cards: [sample] });
  const loaded = await PDFDocument.load(built);
  assert.equal(loaded.getPageCount(), 1);
  const content = pageContent(built);
  assert.equal(content.includes("Times-Roman"), true);
  assert.ok(content.length > 100);
});

test("cut guides are off unless asked for", async () => {
  const plain = await buildQrSheetPdf({ fontBytes, cards: [card(1)] });
  const guided = await buildQrSheetPdf({ fontBytes, cards: [card(1)], cutGuides: true });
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
    () => buildQrSheetPdf({ fontBytes, cards: [good, bad] }),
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
      buildQrSheetPdf({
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

test("a character dropped from the reduced Noto file names the student", async () => {
  await assert.rejects(
    () =>
      buildQrSheetPdf({
        fontBytes,
        cards: [card(1, { name: "Ada Wong", chineseName: "陳Ä", applicationNumber: "1009" })],
      }),
    (error: unknown) => {
      assert.ok(error instanceof QrUnprintableNameError);
      assert.match(error.message, /1009/);
      assert.match(error.message, /Ada Wong/);
      assert.match(error.message, /Ä/);
      assert.equal(error.message.includes("WinAnsi cannot encode"), false);
      return true;
    },
  );
});

test("a Chinese character the font lacks names the student", async () => {
  await assert.rejects(
    () =>
      buildQrSheetPdf({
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
