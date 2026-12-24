import { ReceptionClient } from "./ReceptionClient";

export default function ReceptionPage() {
  return (
    <main className="space-y-6">
      <div className="reception-no-print max-w-2xl space-y-2">
        <h1 className="text-2xl text-foreground">Reception</h1>
        <p className="text-sm text-muted-foreground">
          Scan the invitation letter QR. The last part of that link is the 參考編號. The sticker
          uses our own QR, with the English name, Chinese name, and 提交編號.
        </p>
        <p className="text-sm">
          <a href="/staff/reception/test-label" className="text-primary underline-offset-4 hover:underline">
            Print a test label
          </a>
        </p>
      </div>
      <ReceptionClient />
    </main>
  );
}
