/**
 * One place to change the reception sticker size.
 * Print uses millimetres. The sticker stock is not decided yet, so the
 * default is a 58 mm receipt-style width.
 */
export type ReceptionLabelConfig = {
  widthMm: number;
  heightMm: number;
  paddingMm: number;
  qrMm: number;
  englishFontPt: number;
  chineseFontPt: number;
  numberFontPt: number;
};

export const receptionLabelConfig: ReceptionLabelConfig = {
  widthMm: 58,
  heightMm: 40,
  paddingMm: 2,
  qrMm: 22,
  englishFontPt: 9,
  chineseFontPt: 11,
  numberFontPt: 10,
};

export const RECEPTION_CJK_FONT =
  '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", "Noto Sans CJK TC", "WenQuanYi Micro Hei", sans-serif';

export const SAMPLE_RECEPTION_STUDENT = {
  englishName: "CHAN TAI MAN",
  chineseName: "陳大文",
  applicationNumber: "0101",
} as const;
