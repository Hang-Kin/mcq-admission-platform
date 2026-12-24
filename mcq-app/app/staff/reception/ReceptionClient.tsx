"use client";

import { useEffect, useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { extractReferenceNo } from "@/lib/reception/referenceNo";
import type { ReceptionStudent } from "@/lib/reception/loadStudents";

import { lookupReceptionScan, searchReceptionFallback } from "./actions";
import { ReceptionLabel, receptionPageStyle } from "./ReceptionLabel";
import "./print.css";

export function ReceptionClient() {
  const inputRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const completeTimer = useRef<number | null>(null);
  const [scan, setScan] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [student, setStudent] = useState<ReceptionStudent | null>(null);
  const [matches, setMatches] = useState<ReceptionStudent[]>([]);
  const [autoPrint, setAutoPrint] = useState(false);
  const [pending, startTransition] = useTransition();

  function focusScan() {
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }

  useEffect(() => {
    focusScan();
  }, []);

  function applyResult(
    result: Awaited<ReturnType<typeof lookupReceptionScan>>,
    printIfReady: boolean,
  ) {
    if (result.ok) {
      setStudent(result.student);
      setMatches([]);
      setError(null);
      if (printIfReady) {
        window.setTimeout(() => window.print(), 250);
      }
    } else {
      setStudent(null);
      setMatches(result.matches ?? []);
      setError(result.error);
    }
    setScan("");
    focusScan();
  }

  function runScan(raw: string) {
    const value = raw.trim();
    if (value === "") return;
    startTransition(async () => {
      const result = await lookupReceptionScan(value);
      applyResult(result, autoPrint);
    });
  }

  function onScanChange(value: string) {
    setScan(value);
    if (completeTimer.current) window.clearTimeout(completeTimer.current);
    if (!extractReferenceNo(value)) return;
    completeTimer.current = window.setTimeout(() => {
      runScan(value);
    }, 80);
  }

  function onScanKey(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    if (completeTimer.current) window.clearTimeout(completeTimer.current);
    runScan(scan);
  }

  function runSearch() {
    startTransition(async () => {
      const result = await searchReceptionFallback(search);
      applyResult(result, false);
    });
  }

  return (
    <div className="space-y-6">
      <style>{receptionPageStyle()}</style>
      <div className="reception-no-print max-w-xl space-y-4">
        <div className="space-y-2">
          <Label htmlFor="reception-scan">Scan letter QR here</Label>
          <Input
            id="reception-scan"
            ref={inputRef}
            value={scan}
            autoFocus
            autoComplete="off"
            spellCheck={false}
            className="h-14 text-lg"
            onChange={(event) => onScanChange(event.target.value)}
            onKeyDown={onScanKey}
            disabled={pending}
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            checked={autoPrint}
            onChange={(event) => setAutoPrint(event.target.checked)}
          />
          Auto-print on scan
        </label>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {matches.length > 0 ? (
          <ul className="space-y-2">
            {matches.map((match) => (
              <li key={match.id}>
                <button
                  type="button"
                  className="text-left text-sm text-primary underline-offset-4 hover:underline"
                  onClick={() => {
                    setStudent(match);
                    setMatches([]);
                    setError(null);
                    focusScan();
                  }}
                >
                  {match.applicationNumber} · {match.name} · {match.chineseName} · {match.intake} ·{" "}
                  {match.level}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="space-y-2">
          <Label htmlFor="reception-search">Search by 提交編號 or name</Label>
          <div className="flex gap-2">
            <Input
              id="reception-search"
              ref={searchRef}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  runSearch();
                }
              }}
            />
            <Button type="button" variant="outline" onClick={runSearch} disabled={pending}>
              Search
            </Button>
          </div>
        </div>
      </div>

      {student ? (
        <div className="space-y-3">
          <div className="reception-print-root inline-block border border-border bg-background p-2">
            <ReceptionLabel
              student={{
                englishName: student.name,
                chineseName: student.chineseName,
                applicationNumber: student.applicationNumber,
              }}
            />
          </div>
          <div className="reception-no-print">
            <Button
              type="button"
              onClick={() => {
                window.print();
                focusScan();
              }}
            >
              Print
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
