"use client";

import { useEffect, useRef, useState } from "react";

import { T } from "@/app/admin/T";
import {
  PAGE_HEIGHT_MM,
  PAGE_WIDTH_MM,
  type LaidOutPage,
  type LaidOutSheet,
} from "@/app/admin/exams/labelSheet";
import { t } from "@/lib/i18n/index";

const PX_PER_MM = 96 / 25.4;
const PAGE_WIDTH_PX = Math.round(PAGE_WIDTH_MM * PX_PER_MM);
const PAGE_HEIGHT_PX = Math.round(PAGE_HEIGHT_MM * PX_PER_MM);

const qrCache = new Map<string, Promise<HTMLImageElement | null>>();

function cssColor(value: string): string {
  const match = value.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?/);
  const alpha = match?.[4] == null ? 1 : Number(match[4]);
  if (!match || alpha === 0) return value.startsWith("#") ? value : "#ffffff";
  const hex = (part: string) => Number(part).toString(16).padStart(2, "0");
  return `#${hex(match[1] ?? "0")}${hex(match[2] ?? "0")}${hex(match[3] ?? "0")}`;
}

function loadQr(value: string, ink: string, paper: string): Promise<HTMLImageElement | null> {
  const key = `${ink}\n${paper}\n${value}`;
  const cached = qrCache.get(key);
  if (cached) return cached;
  const pending = import("qrcode")
    .then(({ toDataURL }) =>
      toDataURL(value, {
        errorCorrectionLevel: "M",
        margin: 2,
        width: 180,
        color: { dark: cssColor(ink), light: cssColor(paper) },
      }),
    )
    .then(
      (url) =>
        new Promise<HTMLImageElement | null>((resolve) => {
          const image = new Image();
          image.onload = () => resolve(image);
          image.onerror = () => resolve(null);
          image.src = url;
        }),
    )
    .catch(() => null);
  qrCache.set(key, pending);
  return pending;
}

function drawSheetPage(
  ctx: CanvasRenderingContext2D,
  page: LaidOutPage,
  images: Map<string, HTMLImageElement | null>,
  ink: string,
  paper: string,
) {
  ctx.clearRect(0, 0, PAGE_WIDTH_PX, PAGE_HEIGHT_PX);
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, PAGE_WIDTH_PX, PAGE_HEIGHT_PX);
  ctx.fillStyle = ink;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 3]);
  ctx.globalAlpha = 0.4;
  for (const guide of page.guides) {
    ctx.beginPath();
    ctx.moveTo(guide.x1Mm * PX_PER_MM, guide.y1Mm * PX_PER_MM);
    ctx.lineTo(guide.x2Mm * PX_PER_MM, guide.y2Mm * PX_PER_MM);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  for (const label of page.labels) {
    for (const line of label.lines) {
      if (!line.text) continue;
      const family =
        line.font === "noto"
          ? '"Noto Sans HK", "Noto Sans SC", "Noto Sans TC", "PingFang HK", "Microsoft JhengHei", sans-serif'
          : '"Times New Roman", Times, serif';
      const weight = line.font === "times-bold" ? "700" : "400";
      const size = line.sizePt * (96 / 72);
      ctx.font = `${weight} ${size}px ${family}`;
      ctx.textBaseline = "alphabetic";
      ctx.fillText(line.text, line.xMm * PX_PER_MM, line.baselineFromTopMm * PX_PER_MM);
    }
    if (!label.qrUrl) continue;
    const image = images.get(label.qrUrl);
    if (!image) continue;
    const size = label.qr.sizeMm * PX_PER_MM;
    ctx.drawImage(image, label.qr.xMm * PX_PER_MM, label.qr.yMm * PX_PER_MM, size, size);
  }
}

function PreviewPage({ page, pageCount }: { page: LaidOutPage; pageCount: number }) {
  const frame = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = frame.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setVisible(entry?.isIntersecting === true), {
      rootMargin: "600px 0px",
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    const surface = canvas.current;
    if (!surface) return;
    const context = surface.getContext("2d");
    if (!context) return;
    let cancelled = false;
    const style = getComputedStyle(surface);
    const ink = style.color;
    const paper = style.backgroundColor;
    const values = [...new Set(page.labels.map((label) => label.qrUrl).filter((value): value is string => Boolean(value)))];
    void Promise.all(values.map(async (value) => [value, await loadQr(value, ink, paper)] as const)).then((pairs) => {
      if (cancelled) return;
      drawSheetPage(context, page, new Map(pairs), ink, paper);
    });
    return () => {
      cancelled = true;
    };
  }, [page, visible]);

  return (
    <figure ref={frame} className="mx-auto w-full max-w-[210mm]">
      <div className="relative aspect-[210/297] w-full overflow-hidden border border-border bg-background text-foreground">
        {visible ? (
          <canvas
            ref={canvas}
            width={PAGE_WIDTH_PX}
            height={PAGE_HEIGHT_PX}
            className="h-full w-full bg-background text-foreground"
            aria-hidden="true"
          />
        ) : null}
      </div>
      <figcaption className="mt-2 text-sm text-muted-foreground">
        <T id="schedule.page.pageOf" values={{ page: page.pageIndex + 1, pages: pageCount }} />
      </figcaption>
    </figure>
  );
}

export function LabelRasterPreview({ sheet }: { sheet: LaidOutSheet }) {
  return (
    <div className="space-y-6 print:hidden">
      <div className="sticky top-32 z-20 space-y-1 border border-border bg-background px-4 py-3 text-sm text-foreground">
        <p>{t("students.page.previewCaution", "en")}</p>
        <p>{t("students.page.previewCaution", "zh-Hant")}</p>
      </div>
      {sheet.pages.map((page) => (
        <PreviewPage key={page.pageIndex} page={page} pageCount={sheet.pageCount} />
      ))}
    </div>
  );
}
