/** The three lines a transfer label QR stores. Change this function to change the format. */

export type TransferQrStudent = {
  englishName: string;
  chineseName: string;
  applicationNumber: string;
};

/** One physical line. Newlines in a name become spaces so they cannot add a fourth line. */
function oneLine(value: string): string {
  return value.replace(/[\r\n\u2028\u2029]+/g, " ").replace(/[ \t\f\v]+/g, " ").trim();
}

/**
 * Placeholder payload until the scanning machine's format is confirmed.
 * Always three lines, in this order, even when the Chinese name is empty.
 * The number stays text, so leading zeros are kept.
 */
export function transferQrPayload(student: TransferQrStudent): string {
  const english = oneLine(student.englishName);
  const chinese = oneLine(student.chineseName);
  const number = oneLine(student.applicationNumber);
  return `EN: ${english}\nZH: ${chinese}\nNO: ${number}`;
}
