/**
 * Reception sticker QR payload. Transfer and Pre S1 labels keep their own
 * formats and do not call this function.
 *
 * Three lines, UTF-8, no space after the colon:
 *   EN:<English name>
 *   ZH:<Chinese name>
 *   NO:<application number>
 */

export type ReceptionQrStudent = {
  englishName: string;
  chineseName: string;
  applicationNumber: string;
};

function oneLine(value: string): string {
  return value.replace(/[\r\n\u2028\u2029]+/g, " ").replace(/[ \t\f\v]+/g, " ").trim();
}

export function receptionQrPayload(student: ReceptionQrStudent): string {
  const english = oneLine(student.englishName);
  const chinese = oneLine(student.chineseName);
  const number = oneLine(student.applicationNumber);
  return `EN:${english}\nZH:${chinese}\nNO:${number}`;
}
