"use client";

import { T, TText } from "@/app/admin/T";

import type { ClassifiedTransferRow } from "./importTransfer";

function NoteList({ row }: { row: ClassifiedTransferRow }) {
  return (
    <>
      {row.notes.map((note, index) => (
        <p
          key={`${note.id}-${index}`}
          data-note-tone={note.tone}
          className={
            note.tone === "error"
              ? "text-destructive"
              : note.tone === "warning"
                ? "text-warning"
                : "text-muted-foreground"
          }
        >
          <T id={note.id} values={note.values} />
        </p>
      ))}
    </>
  );
}

export function TransferPreview({
  rows,
  summary,
}: {
  rows: ClassifiedTransferRow[];
  summary: string;
}) {
  return (
    <div className="min-w-0 space-y-3">
      <p className="text-sm text-foreground"><TText text={summary} /></p>
      <div className="max-h-[32rem] overflow-auto">
        <ul className="space-y-4 md:hidden">
          {rows.map((row) => (
            <li
              key={`${row.line}-${row.applicationNumber}-${row.level}-${row.name}`}
              className="border-b pb-4 text-sm"
            >
              <p className="text-foreground">
                <T id="shell.copy.row" /> {row.line}
                {" · "}
                <T id="students.page.code" /> {row.applicationNumber}
                {" · "}
                <T id="students.page.level" /> {row.level}
              </p>
              <p className="break-words text-foreground">{row.name}</p>
              {row.chineseName ? <p className="break-words text-foreground">{row.chineseName}</p> : null}
              <NoteList row={row} />
            </li>
          ))}
        </ul>
        <table className="hidden w-full min-w-[42rem] border-collapse text-left text-sm md:table">
          <thead>
            <tr>
              <th className="border-b py-3 pr-4 whitespace-nowrap"><T id="shell.copy.row" /></th>
              <th className="border-b py-3 pr-4 whitespace-nowrap"><T id="students.page.code" /></th>
              <th className="border-b py-3 pr-4 whitespace-nowrap"><T id="students.page.level" /></th>
              <th className="min-w-[9rem] border-b py-3 pr-4"><T id="students.page.englishName" /></th>
              <th className="min-w-[6rem] border-b py-3 pr-4"><T id="students.page.chineseName" /></th>
              <th className="min-w-[18rem] border-b py-3"><T id="students.page.problems" /></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.line}-${row.applicationNumber}-${row.level}-${row.name}`}>
                <td className="border-b py-3 pr-4 align-top whitespace-nowrap">{row.line}</td>
                <td className="border-b py-3 pr-4 align-top whitespace-nowrap">{row.applicationNumber}</td>
                <td className="border-b py-3 pr-4 align-top whitespace-nowrap">{row.level}</td>
                <td className="border-b py-3 pr-4 align-top break-words">{row.name}</td>
                <td className="border-b py-3 pr-4 align-top break-words">{row.chineseName}</td>
                <td className="border-b py-3 align-top break-words">
                  <NoteList row={row} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
