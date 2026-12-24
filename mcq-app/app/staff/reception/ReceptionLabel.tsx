"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

import {
  RECEPTION_CJK_FONT,
  receptionLabelConfig,
  type ReceptionLabelConfig,
} from "@/lib/reception/labelConfig";
import { receptionQrPayload } from "@/lib/reception/qrPayload";

export type ReceptionLabelStudent = {
  englishName: string;
  chineseName: string;
  applicationNumber: string;
};

export function ReceptionLabel({
  student,
  config = receptionLabelConfig,
}: {
  student: ReceptionLabelStudent;
  config?: ReceptionLabelConfig;
}) {
  const payload = receptionQrPayload(student);
  const [src, setSrc] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    void QRCode.toDataURL(payload, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 256,
      color: { dark: "#000000", light: "#ffffff" },
    }).then((url) => {
      if (!cancelled) setSrc(url);
    });
    return () => {
      cancelled = true;
    };
  }, [payload]);

  return (
    <div
      className="reception-label"
      style={{
        width: `${config.widthMm}mm`,
        height: `${config.heightMm}mm`,
        padding: `${config.paddingMm}mm`,
        fontFamily: RECEPTION_CJK_FONT,
      }}
    >
      <div className="reception-label-text">
        <p className="reception-label-en" style={{ fontSize: `${config.englishFontPt}pt` }}>
          {student.englishName}
        </p>
        <p className="reception-label-zh" style={{ fontSize: `${config.chineseFontPt}pt` }}>
          {student.chineseName}
        </p>
        <p className="reception-label-no" style={{ fontSize: `${config.numberFontPt}pt` }}>
          {student.applicationNumber}
        </p>
      </div>
      {src ? (
        // Print needs a plain img so the QR stays a bitmap.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          width={Math.round(config.qrMm * 8)}
          height={Math.round(config.qrMm * 8)}
          style={{ width: `${config.qrMm}mm`, height: `${config.qrMm}mm` }}
        />
      ) : (
        <div style={{ width: `${config.qrMm}mm`, height: `${config.qrMm}mm` }} />
      )}
    </div>
  );
}

export function receptionPageStyle(config: ReceptionLabelConfig = receptionLabelConfig): string {
  return `@page { size: ${config.widthMm}mm ${config.heightMm}mm; margin: 0; }`;
}
