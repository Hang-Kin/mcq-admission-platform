import assert from "node:assert/strict";
import test from "node:test";

import { PNG } from "pngjs";
import { toBuffer } from "qrcode";
import jsQR from "jsqr";

import { transferQrPayload } from "./transferQr.ts";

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

test("the transfer QR is three data lines and keeps a leading zero", () => {
  const payload = transferQrPayload({
    englishName: " CHAN TAI MAN ",
    chineseName: "陳大文",
    applicationNumber: "0101",
  });
  assert.equal(payload, "EN: CHAN TAI MAN\nZH: 陳大文\nNO: 0101");
  assert.equal(payload.includes("http"), false);
  assert.equal(payload.includes("/session/"), false);
  assert.equal(payload.includes("S1"), false);
});

test("an empty Chinese name still leaves the ZH line", () => {
  const payload = transferQrPayload({
    englishName: "CHAN TAI MAN",
    chineseName: "",
    applicationNumber: "1001",
  });
  assert.equal(payload, "EN: CHAN TAI MAN\nZH: \nNO: 1001");
  assert.equal(payload.split("\n").length, 3);
});

test("line breaks inside a name cannot add a fourth line", () => {
  const payload = transferQrPayload({
    englishName: "CHAN\nTAI MAN",
    chineseName: "陳\r\n大文",
    applicationNumber: "1001\n",
  });
  assert.equal(payload, "EN: CHAN TAI MAN\nZH: 陳 大文\nNO: 1001");
  assert.equal(payload.split("\n").length, 3);
});

test("a scanner reads the Traditional Chinese payload back", async () => {
  const payload = transferQrPayload({
    englishName: "CHAN TAI MAN",
    chineseName: "陳大文彧喆嬡堃",
    applicationNumber: "1001",
  });
  assert.equal(await decode(payload), payload);
});

test("an empty Chinese line still decodes as three lines", async () => {
  const payload = transferQrPayload({
    englishName: "CHAN TAI MAN",
    chineseName: "   ",
    applicationNumber: "0101",
  });
  assert.equal(payload, "EN: CHAN TAI MAN\nZH: \nNO: 0101");
  assert.equal(await decode(payload), payload);
});
