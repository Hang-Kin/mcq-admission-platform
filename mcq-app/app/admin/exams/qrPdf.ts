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

function unprintableNames(
  students: LabelStudent[],
  timesSet: ReadonlySet<number>,
  notoSet: ReadonlySet<number>,
): UnprintableStudent[] {
  const unprintable: UnprintableStudent[] = [];
  for (const student of students) {
    const code = pdfPlainText(student.applicationNumber);
    const english = pdfPlainText(student.englishName);
    const chinese = pdfPlainText(student.chineseName);
    const level = pdfPlainText(student.level);
    const missing =
      missingGlyphs(timesSet, `${code}${english}${level}`) + missingGlyphs(notoSet, chinese);
    if (missing.length > 0) {
      unprintable.push({ applicationNumber: code, name: english, chineseName: chinese, missing });
    }
  }
  return unprintable;
}

export async function buildQrSheetPdf(input: {
  fontBytes: Uint8Array;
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
  // Check the full Noto file first. A later HarfBuzz subset must not hide a missing character.
  const fullNoto = fontCharacters(input.fontBytes);
  const unprintable = unprintableNames(students, timesSet, fullNoto);
  if (unprintable.length > 0) throw new QrUnprintableNameError(unprintable);

  const cleaned = students.map((student) => ({
    ...student,
    englishName: pdfPlainText(student.englishName),
    chineseName: pdfPlainText(student.chineseName),
    applicationNumber: pdfPlainText(student.applicationNumber),
    level: pdfPlainText(student.level),
  }));
  // NotoSansHK-TC.otf is a CFF font. pdf-lib's own subset writes outlines that do not paint.
  // HarfBuzz subsets it first, and the small font is embedded whole (subset: false).
  const subsetBytes = await subsetLabelFont(
    input.fontBytes,
    cleaned.map((student) => student.chineseName).join(""),
  );
  const subsetNoto = fontCharacters(subsetBytes);
  const dropped = unprintableNames(cleaned, timesSet, subsetNoto);
  if (dropped.length > 0) throw new QrUnprintableNameError(dropped);
  const noto = await pdf.embedFont(subsetBytes, { subset: false });
  const measure: TextMeasure = (text, font, size) => {
    const face = font === "noto" ? noto : font === "times-bold" ? timesBold : times;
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
    await drawPage(page, times, timesBold, noto, laidOut, height, imageFor);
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
  noto: PDFFont,
  laidOut: LaidOutSheet["pages"][number],
  pageHeightPt: number,
  imageFor: (value: string) => Promise<PDFImage>,
) {
  const fontFor = (name: LabelFont) => (name === "noto" ? noto : name === "times-bold" ? timesBold : times);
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
      drawLine(page, line, fontFor(line.font), pageHeightPt);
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
