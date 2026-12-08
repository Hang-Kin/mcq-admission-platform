import { readFile } from "node:fs/promises";
import path from "node:path";

import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, setFillingColor, StandardFonts, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { toBuffer } from "qrcode";

import { subsetLabelFont } from "./fontSubset";
import {
  layoutLabelSheet,
  mmToPt,
  pageSizePt,
  type LabelFont,
  type LabelStudent,
  type LaidOutLine,
  type LaidOutSheet,
  type TextMeasure,
} from "./labelSheet";

export const QR_FONT_FILE = "NotoSansHK-TC.otf";
/** Simplified Chinese fallback for characters Noto Sans HK does not contain. */
export const QR_FALLBACK_FONT_FILE = "NotoSansSC-Regular.otf";

export async function readQrFontBytes(root = process.cwd()): Promise<{
  fontBytes: Uint8Array;
  fallbackFontBytes: Uint8Array;
}> {
  const dir = path.join(root, "assets/fonts");
  const [primary, fallback] = await Promise.all([
    readFile(path.join(dir, QR_FONT_FILE)),
    readFile(path.join(dir, QR_FALLBACK_FONT_FILE)),
  ]);
  return {
    fontBytes: new Uint8Array(primary),
    fallbackFontBytes: new Uint8Array(fallback),
  };
}

export type GlyphRun = { font: "primary" | "fallback"; text: string };

/** Primary font first. Fallback only when the primary font has no glyph. */
export function fontRuns(
  text: string,
  primary: ReadonlySet<number>,
  fallback: ReadonlySet<number>,
): GlyphRun[] {
  const runs: GlyphRun[] = [];
  for (const char of text) {
    const code = char.codePointAt(0);
    const font = code != null && !primary.has(code) && fallback.has(code) ? "fallback" : "primary";
    const last = runs[runs.length - 1];
    if (last && last.font === font) last.text += char;
    else runs.push({ font, text: char });
  }
  return runs;
}

// pdf-lib paints with its own colour values. It cannot read the CSS variables in app/globals.css.
// Printed labels stay black.
const INK = rgb(0, 0, 0);

export type QrCard = {
  name: string;
  chineseName: string;
  applicationNumber: string;
  level?: string;
  url: string;
};

export type UnprintableStudent = {
  applicationNumber: string;
  name: string;
  chineseName: string;
  missing: string;
};

export class QrUnprintableNameError extends Error {
  readonly students: UnprintableStudent[];

  constructor(students: UnprintableStudent[]) {
    const listed = students
      .map((student) => {
        const who = [student.applicationNumber, student.name, student.chineseName]
          .filter((part) => part.length > 0)
          .join(" ");
        return `${who} (missing ${student.missing})`;
      })
      .join("; ");
    super(`The font cannot print these names: ${listed}`);
    this.name = "QrUnprintableNameError";
    this.students = students;
  }
}

export class QrNameDoesNotFitError extends Error {
  readonly students: Array<{ applicationNumber: string; name: string }>;

  constructor(students: Array<{ applicationNumber: string; name: string }>) {
    const listed = students
      .map((student) =>
        [student.applicationNumber, student.name].filter((part) => part.length > 0).join(" "),
      )
      .join("; ");
    super(`These names are too long to fit on the label: ${listed}`);
    this.name = "QrNameDoesNotFitError";
    this.students = students;
  }
}

export function pdfPlainText(value: string): string {
  return value
    .replace(/[\u2018\u2019\u2032]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u00A0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function missingGlyphs(supported: ReadonlySet<number>, text: string): string {
  let missing = "";
  const seen = new Set<number>();
  for (const char of text) {
    const code = char.codePointAt(0);
    if (code == null || seen.has(code)) continue;
    seen.add(code);
    if (!supported.has(code)) missing += char;
  }
  return missing;
}

function drawInkText(page: PDFPage, text: string, font: PDFFont, x: number, y: number, size: number) {
  page.pushOperators(setFillingColor(INK));
  page.drawText(text, { x, y, size, font, color: rgb(0, 0, 0) });
}

function pdfY(fromTopMm: number, pageHeightPt: number): number {
  return pageHeightPt - mmToPt(fromTopMm);
}

function fontCharacters(bytes: Uint8Array): Set<number> {
  const face = fontkit.create(bytes) as { characterSet?: Iterable<number> };
  return new Set(face.characterSet ?? []);
}

type CjkFaces = {
  noto: PDFFont;
  notoFallback: PDFFont | null;
  primarySet: ReadonlySet<number>;
  fallbackSet: ReadonlySet<number>;
};

function coveredCharacters(primary: ReadonlySet<number>, fallback: ReadonlySet<number>): Set<number> {
  const covered = new Set<number>(primary);
  for (const code of fallback) covered.add(code);
  return covered;
}

/** Characters the primary font will draw, then characters only the fallback can draw. */
function splitUsedCharacters(
  text: string,
  primary: ReadonlySet<number>,
  fallback: ReadonlySet<number>,
): { primaryText: string; fallbackText: string } {
  let primaryText = "";
  let fallbackText = "";
  const seen = new Set<number>();
  for (const char of text) {
    const code = char.codePointAt(0);
    if (code == null || seen.has(code)) continue;
    seen.add(code);
    if (primary.has(code)) primaryText += char;
    else if (fallback.has(code)) fallbackText += char;
  }
  return { primaryText, fallbackText };
}

function unprintableNames(
  students: LabelStudent[],
  timesSet: ReadonlySet<number>,
  primarySet: ReadonlySet<number>,
  fallbackSet: ReadonlySet<number>,
): UnprintableStudent[] {
  const cjk = coveredCharacters(primarySet, fallbackSet);
  const unprintable: UnprintableStudent[] = [];
  for (const student of students) {
    const code = pdfPlainText(student.applicationNumber);
    const english = pdfPlainText(student.englishName);
    const chinese = pdfPlainText(student.chineseName);
    const level = pdfPlainText(student.level);
    const missing = missingGlyphs(timesSet, `${code}${english}${level}`) + missingGlyphs(cjk, chinese);
    if (missing.length > 0) {
      unprintable.push({ applicationNumber: code, name: english, chineseName: chinese, missing });
    }
  }
  return unprintable;
}

function faceForRun(font: GlyphRun["font"], faces: CjkFaces): PDFFont {
  if (font === "fallback") {
    if (!faces.notoFallback) throw new Error("The fallback font was not embedded.");
    return faces.notoFallback;
  }
  return faces.noto;
}

function cjkWidth(text: string, size: number, faces: CjkFaces): number {
  let width = 0;
  for (const run of fontRuns(text, faces.primarySet, faces.fallbackSet)) {
    width += faceForRun(run.font, faces).widthOfTextAtSize(run.text, size);
  }
  return width;
}

export async function buildQrSheetPdf(input: {
  fontBytes: Uint8Array;
  fallbackFontBytes: Uint8Array;
  students?: LabelStudent[];
  /** One label each. Kept so a caller can pass a flat list of cards. */
  cards?: QrCard[];
  skipFirst?: number;
  startEachStudentInNewColumn?: boolean;
  cutGuides?: boolean;
}): Promise<Uint8Array> {
  const students = sheetStudents(input);
  const pdf = await PDFDocument.create();
  pdf.registerFontkit({
    create(buffer: Uint8Array) {
      return fontkit.create(buffer) as never;
    },
  });
  pdf.setTitle("QR codes");
  const times = await pdf.embedFont(StandardFonts.TimesRoman);
  const timesBold = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const timesSet = new Set(times.getCharacterSet());
  // Check the full font files first. A later HarfBuzz subset must not hide a missing character.
  // Chinese is printed as stored. It is not converted between Simplified and Traditional.
  const fullPrimary = fontCharacters(input.fontBytes);
  const fullFallback = fontCharacters(input.fallbackFontBytes);
  const unprintable = unprintableNames(students, timesSet, fullPrimary, fullFallback);
  if (unprintable.length > 0) throw new QrUnprintableNameError(unprintable);

  const cleaned = students.map((student) => ({
    ...student,
    englishName: pdfPlainText(student.englishName),
    chineseName: pdfPlainText(student.chineseName),
    applicationNumber: pdfPlainText(student.applicationNumber),
    level: pdfPlainText(student.level),
  }));
  const used = splitUsedCharacters(
    cleaned.map((student) => student.chineseName).join(""),
    fullPrimary,
    fullFallback,
  );
  // Both label fonts are CFF. pdf-lib's own subset writes outlines that do not paint.
  // HarfBuzz subsets each font to the characters it will draw, then that small font is embedded whole.
  const primaryBytes = await subsetLabelFont(input.fontBytes, used.primaryText);
  const fallbackBytes =
    used.fallbackText.length > 0 ? await subsetLabelFont(input.fallbackFontBytes, used.fallbackText) : null;
  const primarySet = fontCharacters(primaryBytes);
  const fallbackSet = fallbackBytes ? fontCharacters(fallbackBytes) : new Set<number>();
  const dropped = unprintableNames(cleaned, timesSet, primarySet, fallbackSet);
  if (dropped.length > 0) throw new QrUnprintableNameError(dropped);
  const noto = await pdf.embedFont(primaryBytes, { subset: false });
  const notoFallback = fallbackBytes ? await pdf.embedFont(fallbackBytes, { subset: false }) : null;
  const faces: CjkFaces = { noto, notoFallback, primarySet, fallbackSet };
  const measure: TextMeasure = (text, font, size) => {
    if (font === "noto") return cjkWidth(text, size, faces);
    const face = font === "times-bold" ? timesBold : times;
    return face.widthOfTextAtSize(text, size);
  };
  const sheet = layoutLabelSheet(cleaned, {
    skipFirst: input.skipFirst ?? 0,
    startEachStudentInNewColumn: input.startEachStudentInNewColumn ?? false,
    cutGuides: input.cutGuides ?? false,
    measure,
  });
  if (sheet.overflowIds.length > 0) {
    throw new QrNameDoesNotFitError(
      sheet.overflowIds.map((id) => {
        const student = cleaned.find((item) => item.id === id);
        return {
          applicationNumber: student?.applicationNumber ?? "",
          name: student?.englishName ?? "",
        };
      }),
    );
  }

  const { width, height } = pageSizePt();
  const pageCount = Math.max(sheet.pageCount, sheet.pages.length);
  if (pageCount === 0) {
    pdf.addPage([width, height]);
    return pdf.save();
  }
  const images = new Map<string, PDFImage>();
  const imageFor = async (value: string) => {
    const cached = images.get(value);
    if (cached) return cached;
    const png = await toBuffer(value, {
      type: "png",
      errorCorrectionLevel: "M",
      margin: 2,
      width: 280,
    });
    const image = await pdf.embedPng(png);
    images.set(value, image);
    return image;
  };
  for (const laidOut of sheet.pages) {
    const page = pdf.addPage([width, height]);
    await drawPage(page, times, timesBold, faces, laidOut, height, imageFor);
  }
  return pdf.save();
}

function sheetStudents(input: {
  students?: LabelStudent[];
  cards?: QrCard[];
}): LabelStudent[] {
  if (input.students) return input.students;
  return (input.cards ?? []).map((card, index) => ({
    id: `${card.applicationNumber}-${index}`,
    englishName: card.name,
    chineseName: card.chineseName,
    applicationNumber: card.applicationNumber,
    level: card.level ?? "Pre S1",
    qrUrl: card.url,
    copies: 1,
  }));
}

async function drawPage(
  page: PDFPage,
  times: PDFFont,
  timesBold: PDFFont,
  faces: CjkFaces,
  laidOut: LaidOutSheet["pages"][number],
  pageHeightPt: number,
  imageFor: (value: string) => Promise<PDFImage>,
) {
  const fontFor = (name: LabelFont) =>
    name === "noto" ? faces.noto : name === "times-bold" ? timesBold : times;
  for (const guide of laidOut.guides) {
    page.drawLine({
      start: { x: mmToPt(guide.x1Mm), y: pdfY(guide.y1Mm, pageHeightPt) },
      end: { x: mmToPt(guide.x2Mm), y: pdfY(guide.y2Mm, pageHeightPt) },
      thickness: 0.4,
      color: rgb(0, 0, 0),
      dashArray: [3, 2],
    });
  }
  for (const label of laidOut.labels) {
    for (const line of label.lines) {
      if (line.font === "noto") drawCjkLine(page, line, faces, pageHeightPt);
      else drawLine(page, line, fontFor(line.font), pageHeightPt);
    }
    if (!label.qrUrl) continue;
    const image = await imageFor(label.qrUrl);
    const size = mmToPt(label.qr.sizeMm);
    page.drawImage(image, {
      x: mmToPt(label.qr.xMm),
      y: pdfY(label.qr.yMm + label.qr.sizeMm, pageHeightPt),
      width: size,
      height: size,
    });
  }
}

function drawLine(page: PDFPage, line: LaidOutLine, font: PDFFont, pageHeightPt: number) {
  if (!line.text) return;
  drawInkText(page, line.text, font, mmToPt(line.xMm), pdfY(line.baselineFromTopMm, pageHeightPt), line.sizePt);
}

function drawCjkLine(page: PDFPage, line: LaidOutLine, faces: CjkFaces, pageHeightPt: number) {
  if (!line.text) return;
  const y = pdfY(line.baselineFromTopMm, pageHeightPt);
  let x = mmToPt(line.xMm);
  for (const run of fontRuns(line.text, faces.primarySet, faces.fallbackSet)) {
    const face = faceForRun(run.font, faces);
    drawInkText(page, run.text, face, x, y, line.sizePt);
    x += face.widthOfTextAtSize(run.text, line.sizePt);
  }
}
