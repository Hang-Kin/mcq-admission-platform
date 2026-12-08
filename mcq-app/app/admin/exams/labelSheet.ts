/**
 * One label-sheet layout for the on-screen preview and the PDF.
 * Positions are millimetres from the top-left of an A4 page.
 * Change the named constants if a printer shifts the stock.
 */

export const MM_TO_PT = 72 / 25.4;
export const PT_TO_MM = 25.4 / 72;

export const PAGE_WIDTH_MM = 210;
export const PAGE_HEIGHT_MM = 297;
export const MARGIN_TOP_MM = 21;
export const MARGIN_BOTTOM_MM = 21;
export const MARGIN_LEFT_MM = 8.5;
export const MARGIN_RIGHT_MM = 8.5;
export const LABEL_COLUMNS = 2;
export const LABEL_ROWS = 6;
export const LABELS_PER_PAGE = LABEL_COLUMNS * LABEL_ROWS;
export const LABEL_WIDTH_MM = 96.5;
export const LABEL_HEIGHT_MM = 42.5;

export const LABEL_PAD_MM = 4;
/** Drawn QR square. 28 mm is 80% of the previous 35 mm, and the two-module quiet zone scales with it. */
export const QR_SIZE_MM = 28;
/** Gap from that square to the right edge of the label. */
export const QR_QUIET_MM = 2;
export const TEXT_QR_GAP_MM = 2;
/** Text still clears the previous 35 mm square, so names and the year level stay put. */
const TEXT_QR_RESERVE_MM = 35;

export const ENGLISH_START_PT = 12;
export const CHINESE_START_PT = 13;
export const NUMBER_PT = 14;
export const LEVEL_PT = 24;
export const MIN_TEXT_PT = 8;
export const MAX_NAME_LINES = 2;

export const MIN_COPIES = 1;
export const MAX_COPIES = 24;
export const MAX_SKIP = LABELS_PER_PAGE - 1;

/** Fixed rows inside the label, from the top of the label. Empty Chinese still occupies its band. */
export const ROW_BANDS_MM = {
  english: { top: 4, height: 7 },
  chinese: { top: 11, height: 8 },
  number: { top: 19, height: 5.5 },
  level: { top: 24.5, height: 14 },
} as const;

export type LabelFont = "times" | "times-bold" | "noto";

export type TextMeasure = (text: string, font: LabelFont, sizePt: number) => number;

export type LabelStudent = {
  id: string;
  englishName: string;
  chineseName: string;
  applicationNumber: string;
  level: string;
  /** Null until a token exists. The preview draws a placeholder and does not invent a token. */
  qrUrl: string | null;
  copies: number;
};

export type LabelLineRole = "english" | "chinese" | "number" | "level";

export type LaidOutLine = {
  role: LabelLineRole;
  text: string;
  font: LabelFont;
  sizePt: number;
  /** Millimetres from the left of the page. */
  xMm: number;
  /** Baseline, millimetres from the top of the page. */
  baselineFromTopMm: number;
  widthMm: number;
};

export type LaidOutLabel = {
  studentId: string;
  pageIndex: number;
  column: number;
  row: number;
  slotIndex: number;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  lines: LaidOutLine[];
  qr: { xMm: number; yMm: number; sizeMm: number };
  qrUrl: string | null;
};

export type CutGuide = { x1Mm: number; y1Mm: number; x2Mm: number; y2Mm: number };

export type LaidOutPage = {
  pageIndex: number;
  labels: LaidOutLabel[];
  guides: CutGuide[];
};

export type LaidOutSheet = {
  pages: LaidOutPage[];
  studentCount: number;
  labelCount: number;
  pageCount: number;
  /** Students whose text could not stay inside the text column. */
  overflowIds: string[];
};

export type LabelSheetOptions = {
  skipFirst: number;
  startEachStudentInNewColumn: boolean;
  cutGuides: boolean;
  measure: TextMeasure;
};

export function mmToPt(mm: number): number {
  return mm * MM_TO_PT;
}

export function pageSizePt(): { width: number; height: number } {
  return { width: mmToPt(PAGE_WIDTH_MM), height: mmToPt(PAGE_HEIGHT_MM) };
}

export function textColumnWidthMm(): number {
  return LABEL_WIDTH_MM - LABEL_PAD_MM - TEXT_QR_GAP_MM - TEXT_QR_RESERVE_MM - QR_QUIET_MM;
}

export function parseCopies(value: unknown): number | null {
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isInteger(number) || number < MIN_COPIES || number > MAX_COPIES) return null;
  return number;
}

export function parseSkip(value: unknown): number | null {
  if (value == null || value === "") return 0;
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isInteger(number) || number < 0 || number > MAX_SKIP) return null;
  return number;
}

export function sessionQrUrl(origin: string, token: string): string {
  return `${origin.replace(/\/$/, "")}/session/${token}`;
}

export function resolveSheetOrigin(envValue: string | undefined, fallback: string): string {
  const fromEnv = envValue?.replace(/\/$/, "") ?? "";
  if (fromEnv.length > 0) return fromEnv;
  return fallback.replace(/\/$/, "");
}

export function clampCopies(value: number): number {
  if (!Number.isFinite(value)) return MIN_COPIES;
  return Math.min(MAX_COPIES, Math.max(MIN_COPIES, Math.round(value)));
}

type SlotAssignment = { studentIndex: number; slotIndex: number };

/** Column-major: down the left column, then down the right column. */
export function slotOnPage(slotIndex: number): { pageIndex: number; column: number; row: number } {
  const pageIndex = Math.floor(slotIndex / LABELS_PER_PAGE);
  const within = slotIndex % LABELS_PER_PAGE;
  return {
    pageIndex,
    column: Math.floor(within / LABEL_ROWS),
    row: within % LABEL_ROWS,
  };
}

export function assignLabelSlots(
  copies: number[],
  options: { skipFirst: number; startEachStudentInNewColumn: boolean },
): SlotAssignment[] {
  const skip = Math.min(MAX_SKIP, Math.max(0, Math.trunc(options.skipFirst)));
  let cursor = skip;
  const assigned: SlotAssignment[] = [];
  for (let studentIndex = 0; studentIndex < copies.length; studentIndex += 1) {
    const count = clampCopies(copies[studentIndex] ?? 1);
    if (options.startEachStudentInNewColumn && cursor % LABEL_ROWS !== 0) {
      cursor += LABEL_ROWS - (cursor % LABEL_ROWS);
    }
    for (let copy = 0; copy < count; copy += 1) {
      assigned.push({ studentIndex, slotIndex: cursor });
      cursor += 1;
    }
  }
  return assigned;
}

function wrapText(text: string, widthOf: (value: string) => number, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter((word) => word.length > 0);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = "";

  function pushLongWord(word: string) {
    let piece = "";
    for (const char of word) {
      const next = piece + char;
      if (widthOf(next) <= maxWidth) piece = next;
      else {
        if (piece) lines.push(piece);
        piece = char;
      }
    }
    current = piece;
  }

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (current && widthOf(next) <= maxWidth) current = next;
    else {
      if (current) lines.push(current);
      if (widthOf(word) <= maxWidth) current = word;
      else pushLongWord(word);
    }
  }
  if (current) lines.push(current);
  return lines;
}

function fitText(
  text: string,
  font: LabelFont,
  preferredPt: number,
  maxWidthPt: number,
  measure: TextMeasure,
): { lines: string[]; sizePt: number; fits: boolean } {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return { lines: [], sizePt: preferredPt, fits: true };

  for (let size = preferredPt; size >= MIN_TEXT_PT; size -= 0.5) {
    if (measure(clean, font, size) <= maxWidthPt) return { lines: [clean], sizePt: size, fits: true };
  }
  for (let size = preferredPt; size >= MIN_TEXT_PT; size -= 0.5) {
    const lines = wrapText(clean, (value) => measure(value, font, size), maxWidthPt);
    if (linesFit(clean, lines, (value) => measure(value, font, size), maxWidthPt)) {
      return { lines, sizePt: size, fits: true };
    }
  }
  const split = splitIntoTwoLines(clean, (value) => measure(value, font, MIN_TEXT_PT), maxWidthPt);
  return { lines: split.lines, sizePt: MIN_TEXT_PT, fits: split.fits };
}

function linesFit(
  original: string,
  lines: string[],
  widthOf: (value: string) => number,
  maxWidth: number,
): boolean {
  if (lines.length === 0 || lines.length > MAX_NAME_LINES) return false;
  if (!lines.every((line) => widthOf(line) <= maxWidth + 0.01)) return false;
  return original.replace(/\s+/g, "") === lines.join("").replace(/\s+/g, "");
}

/** Two lines at the minimum size. Breaks a long word when a word wrap would need a third line. */
function splitIntoTwoLines(
  text: string,
  widthOf: (value: string) => number,
  maxWidth: number,
): { lines: string[]; fits: boolean } {
  const wrapped = wrapText(text, widthOf, maxWidth);
  if (linesFit(text, wrapped, widthOf, maxWidth)) return { lines: wrapped, fits: true };
  const chars = [...text];
  let best = -1;
  let prefix = "";
  for (let index = 0; index < chars.length; index += 1) {
    const next = prefix + chars[index];
    if (widthOf(next) > maxWidth) break;
    prefix = next;
    const rest = chars.slice(index + 1).join("").trim();
    if (rest.length === 0 || widthOf(rest) <= maxWidth) best = index;
  }
  if (best < 0) return { lines: [prefix], fits: false };
  const line1 = chars.slice(0, best + 1).join("").trim();
  const line2 = chars.slice(best + 1).join("").trim();
  const lines = line2 ? [line1, line2] : [line1];
  return { lines, fits: linesFit(text, lines, widthOf, maxWidth) };
}

function baselines(bandTopMm: number, bandHeightMm: number, lineCount: number, sizePt: number): number[] {
  if (lineCount <= 0) return [];
  const sizeMm = sizePt * PT_TO_MM;
  const step = sizeMm * 1.15;
  const block = step * lineCount;
  const first = bandTopMm + Math.max(0, (bandHeightMm - block) / 2) + sizeMm * 0.8;
  return Array.from({ length: lineCount }, (_, index) => first + index * step);
}

function labelOrigin(slotIndex: number): { pageIndex: number; column: number; row: number; xMm: number; yMm: number } {
  const place = slotOnPage(slotIndex);
  return {
    ...place,
    xMm: MARGIN_LEFT_MM + place.column * LABEL_WIDTH_MM,
    yMm: MARGIN_TOP_MM + place.row * LABEL_HEIGHT_MM,
  };
}

function guidesForPage(): CutGuide[] {
  const guides: CutGuide[] = [];
  const left = MARGIN_LEFT_MM;
  const right = MARGIN_LEFT_MM + LABEL_COLUMNS * LABEL_WIDTH_MM;
  const top = MARGIN_TOP_MM;
  const bottom = MARGIN_TOP_MM + LABEL_ROWS * LABEL_HEIGHT_MM;
  for (let column = 0; column <= LABEL_COLUMNS; column += 1) {
    const x = left + column * LABEL_WIDTH_MM;
    guides.push({ x1Mm: x, y1Mm: top, x2Mm: x, y2Mm: bottom });
  }
  for (let row = 0; row <= LABEL_ROWS; row += 1) {
    const y = top + row * LABEL_HEIGHT_MM;
    guides.push({ x1Mm: left, y1Mm: y, x2Mm: right, y2Mm: y });
  }
  return guides;
}

export function layoutLabelSheet(students: LabelStudent[], options: LabelSheetOptions): LaidOutSheet {
  const printable = students;
  const assigned = assignLabelSlots(
    printable.map((student) => student.copies),
    options,
  );
  const maxWidthPt = mmToPt(textColumnWidthMm());
  const overflowIds: string[] = [];
  const labels: LaidOutLabel[] = [];

  for (const slot of assigned) {
    const student = printable[slot.studentIndex];
    if (!student) continue;
    const origin = labelOrigin(slot.slotIndex);
    const textX = origin.xMm + LABEL_PAD_MM;
    const qr = {
      xMm: origin.xMm + LABEL_WIDTH_MM - QR_QUIET_MM - QR_SIZE_MM,
      yMm: origin.yMm + (LABEL_HEIGHT_MM - QR_SIZE_MM) / 2,
      sizeMm: QR_SIZE_MM,
    };

    const english = fitText(student.englishName, "times", ENGLISH_START_PT, maxWidthPt, options.measure);
    const chinese = fitText(student.chineseName, "noto", CHINESE_START_PT, maxWidthPt, options.measure);
    const number = fitText(student.applicationNumber, "times", NUMBER_PT, maxWidthPt, options.measure);
    const level = fitText(student.level, "times-bold", LEVEL_PT, maxWidthPt, options.measure);
    if (!english.fits || !chinese.fits || !number.fits || !level.fits) {
      if (!overflowIds.includes(student.id)) overflowIds.push(student.id);
    }

    const lines: LaidOutLine[] = [];
    function pushLines(
      role: LabelLineRole,
      fitted: { lines: string[]; sizePt: number },
      font: LabelFont,
      band: { top: number; height: number },
    ) {
      const ys = baselines(origin.yMm + band.top, band.height, Math.max(fitted.lines.length, 0), fitted.sizePt);
      fitted.lines.forEach((text, index) => {
        const widthPt = options.measure(text, font, fitted.sizePt);
        lines.push({
          role,
          text,
          font,
          sizePt: fitted.sizePt,
          xMm: textX,
          baselineFromTopMm: ys[index] ?? origin.yMm + band.top,
          widthMm: widthPt * PT_TO_MM,
        });
      });
    }
    pushLines("english", english, "times", ROW_BANDS_MM.english);
    pushLines("chinese", chinese, "noto", ROW_BANDS_MM.chinese);
    pushLines("number", number, "times", ROW_BANDS_MM.number);
    pushLines("level", level, "times-bold", ROW_BANDS_MM.level);

    labels.push({
      studentId: student.id,
      pageIndex: origin.pageIndex,
      column: origin.column,
      row: origin.row,
      slotIndex: slot.slotIndex,
      xMm: origin.xMm,
      yMm: origin.yMm,
      widthMm: LABEL_WIDTH_MM,
      heightMm: LABEL_HEIGHT_MM,
      lines,
      qr,
      qrUrl: student.qrUrl,
    });
  }

  const pageCount = labels.reduce((max, label) => Math.max(max, label.pageIndex + 1), 0);
  const pages: LaidOutPage[] = [];
  for (let pageIndex = 0; pageIndex < pageCount; pageIndex += 1) {
    pages.push({
      pageIndex,
      labels: labels.filter((label) => label.pageIndex === pageIndex),
      guides: options.cutGuides ? guidesForPage() : [],
    });
  }

  return {
    pages,
    studentCount: printable.length,
    labelCount: labels.length,
    pageCount,
    overflowIds,
  };
}

/** Screen measure used until Times is loaded. CJK is one em. Latin is a Times-like average, slightly wide so text stays left of the QR. */
export function estimateMeasure(text: string, font: LabelFont, sizePt: number): number {
  const latin = font === "times-bold" ? 0.56 : 0.5;
  let width = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    width += code > 0xff ? sizePt : sizePt * latin;
  }
  return width;
}

export function compareLabelStudents(
  a: { applicationNumber: string; englishName: string },
  b: { applicationNumber: string; englishName: string },
): number {
  return a.applicationNumber.localeCompare(b.applicationNumber) || a.englishName.localeCompare(b.englishName);
}
