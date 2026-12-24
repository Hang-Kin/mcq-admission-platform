import assert from "node:assert/strict";
import test from "node:test";

import { PNG } from "pngjs";
import { toBuffer } from "qrcode";
import jsQR from "jsqr";

import { receptionQrPayload } from "./qrPayload.ts";

async function decode(payload: string): Promise<string | null> {
  const png = await toBuffer(payload, {
    type: "png",
    errorCorrectionLevel: "M",
    margin: 2,
    width: 280,
  });
  const image = PNG.sync.read(png);
  const result = jsQR(new Uint8ClampedArray(image.data), image.width, image.height);
  return result?.data ?? null;
}

test("the reception QR is three lines in order with no space after the colon", () => {
  const payload = receptionQrPayload({
    englishName: " CHAN TAI MAN ",
    chineseName: "陳大文",
    applicationNumber: "0101",
  });
  assert.equal(payload, "EN:CHAN TAI MAN\nZH:陳大文\nNO:0101");
  assert.equal(payload.split("\n").length, 3);
  assert.equal(payload.includes("EN: "), false);
});

test("Chinese characters are preserved", () => {
  const payload = receptionQrPayload({
    englishName: "CHAN TAI MAN",
    chineseName: "陳大文彧喆嬡堃",
    applicationNumber: "1001",
  });
  assert.equal(payload.split("\n")[1], "ZH:陳大文彧喆嬡堃");
});

test("an empty Chinese name still leaves the ZH line", () => {
  const payload = receptionQrPayload({
    englishName: "CHAN TAI MAN",
    chineseName: "",
    applicationNumber: "1001",
  });
  assert.equal(payload, "EN:CHAN TAI MAN\nZH:\nNO:1001");
});

test("a scanner reads the Traditional Chinese reception payload back", async () => {
  const payload = receptionQrPayload({
    englishName: "CHAN TAI MAN",
    chineseName: "陳大文",
    applicationNumber: "0101",
  });
  assert.equal(await decode(payload), payload);
});
