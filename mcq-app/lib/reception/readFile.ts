import ExcelJS from "exceljs";
import Papa from "papaparse";

import { mapReceptionSheet, type ReceptionInputRow } from "./importClassify";

const MAX_SHEET_BYTES = 5_000_000;

export type ReceptionSheetResult =
  | { ok: true; rows: ReceptionInputRow[] }
  | { ok: false; error: string };

function cellText(value: ExcelJS.CellValue): { text: string; numeric: boolean } {
  if (value == null) return { text: "", numeric: false };
  if (typeof value === "number" && Number.isFinite(value)) {
    return { text: String(value), numeric: true };
  }
  if (typeof value === "string") return { text: value, numeric: false };
  if (typeof value === "boolean") return { text: value ? "TRUE" : "FALSE", numeric: false };
  if (value instanceof Date) return { text: value.toISOString(), numeric: false };
  if (typeof value === "object") {
    if ("richText" in value && Array.isArray(value.richText)) {
      return { text: value.richText.map((part) => part.text).join(""), numeric: false };
    }
    if ("text" in value && typeof value.text === "string") {
      return { text: value.text, numeric: false };
    }
    if ("result" in value) return cellText(value.result as ExcelJS.CellValue);
  }
  return { text: String(value), numeric: false };
}

async function readXlsx(bytes: Uint8Array): Promise<ReceptionSheetResult> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(Uint8Array.from(bytes).buffer);
  } catch {
    return { ok: false, error: "Could not read that spreadsheet." };
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) return { ok: false, error: "The spreadsheet has no sheet." };

  const grid: Array<{ line: number; cells: string[]; numeric: boolean[] }> = [];
  sheet.eachRow({ includeEmpty: false }, (row, line) => {
    const cells: string[] = [];
    const numeric: boolean[] = [];
    const width = Math.max(row.cellCount, 1);
    for (let index = 1; index <= width; index += 1) {
      const parsed = cellText(row.getCell(index).value);
      cells.push(parsed.text);
      numeric.push(parsed.numeric);
    }
    if (cells.some((cell) => cell.trim() !== "")) {
      grid.push({ line, cells, numeric });
    }
  });

  if (grid.length === 0) return { ok: false, error: "The file has no rows." };
  const [headerRow, ...dataRows] = grid;
  return mapReceptionSheet(headerRow?.cells ?? [], dataRows);
}

function readCsv(bytes: Uint8Array): ReceptionSheetResult {
  const text = new TextDecoder("utf-8").decode(bytes).replace(/^\uFEFF/, "");
  const parsed = Papa.parse<unknown[]>(text, {
    header: false,
    skipEmptyLines: false,
    dynamicTyping: false,
  });
  const fatal = parsed.errors.find((error) => error.type === "Quotes");
  if (fatal) return { ok: false, error: "Could not read that CSV file." };

  const grid: Array<{ line: number; cells: string[]; numeric: boolean[] }> = [];
  for (let index = 0; index < parsed.data.length; index += 1) {
    const row = parsed.data[index];
    if (!Array.isArray(row)) {
      return { ok: false, error: "A cell was read as a number. The code must stay text." };
    }
    const cells: string[] = [];
    for (const value of row) {
      if (typeof value === "number") {
        return { ok: false, error: "A cell was read as a number. The code must stay text." };
      }
      cells.push(value == null ? "" : String(value));
    }
    if (cells.every((cell) => cell.trim() === "")) continue;
    grid.push({
      line: index + 1,
      cells,
      numeric: cells.map(() => false),
    });
  }
  if (grid.length === 0) return { ok: false, error: "The file has no rows." };
  const [headerRow, ...dataRows] = grid;
  return mapReceptionSheet(headerRow?.cells ?? [], dataRows);
}

export async function readReceptionFile(
  name: string,
  bytes: Uint8Array,
): Promise<ReceptionSheetResult> {
  if (bytes.byteLength > MAX_SHEET_BYTES) {
    return { ok: false, error: "The file is larger than 5 MB." };
  }
  const lower = name.trim().toLowerCase();
  if (lower.endsWith(".csv")) return readCsv(bytes);
  if (lower.endsWith(".xlsx")) return readXlsx(bytes);
  return { ok: false, error: "Upload a .xlsx or .csv file." };
}
