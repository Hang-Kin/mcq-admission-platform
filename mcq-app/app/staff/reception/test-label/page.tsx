"use client";

import { SAMPLE_RECEPTION_STUDENT } from "@/lib/reception/labelConfig";

import { ReceptionLabel, receptionPageStyle } from "../ReceptionLabel";
import "../print.css";

export default function ReceptionTestLabelPage() {
  return (
    <main className="space-y-6">
      <style>{receptionPageStyle()}</style>
      <div className="reception-no-print max-w-2xl space-y-2">
        <h1 className="text-2xl text-foreground">Reception test label</h1>
        <p className="text-sm text-muted-foreground">
          Sample sticker for printer and scanner checks. The QR text is the reception format, not
          the transfer or Pre S1 label format.
        </p>
        <button
          type="button"
          className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground"
          onClick={() => window.print()}
        >
          Print sample
        </button>
      </div>
      <div className="reception-print-root inline-block border border-border bg-background p-2">
        <ReceptionLabel student={SAMPLE_RECEPTION_STUDENT} />
      </div>
    </main>
  );
}
