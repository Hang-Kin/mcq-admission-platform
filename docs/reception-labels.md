# Reception labels

Staff scan the invitation-letter QR at the counter. The platform looks up
the student by 參考編號 and prints a sticker with our own QR.

This is separate from Pre S1 exam QR codes and from transfer paper labels.
Those existing PDFs and QR strings are unchanged.

## Setup

1. Review `docs/reception-labels-migration.sql`. Do not apply it until the
   SQL has been checked. A cloud agent must not run it.
2. After the column exists, an admin opens `/admin/reception/import` and
   uploads the school spreadsheet (`.xlsx` or `.csv`). Required headers,
   matched by name: `參考編號`, `提交編號`, `English Name`, `Chinese Name`.
3. Preview first. Confirm writes `reference_no`, `name`, and `chinese_name`
   on the matching student. Students are not added or deleted.
4. The live unique key is `(intake, level, application_number)`. The same
   4-digit 提交編號 can exist at two levels. If that happens, the preview
   marks a conflict and skips the row. The importer does not guess.
5. Staff open `/staff/reception` to scan. `/staff/reception/test-label`
   prints a sample sticker. `/admin/reception/backup-sheet` prints an A4
   sheet for manual attendance.

Until the SQL is applied, these pages stay up and show that 參考編號 is
waiting for a database update.

## Test with a scanner

1. Open Notepad (or any plain text field) first.
2. Scan a letter QR. The scanner should type a URL and may send Enter.
3. Confirm the last path segment is the 參考編號, two letters and four
   digits, for example `KE1929`. The migration CHECK is `^[A-Z]{2}[0-9]{4}$`.
   A six-digit token such as `KE192949` does not match that CHECK.
4. Then open `/staff/reception`, click the scan box, and scan again.
5. Print from `/staff/reception/test-label` and scan the printed sticker
   back into Notepad. The three lines should be:

```
EN:<English name>
ZH:<Chinese name>
NO:<application number>
```

There is no space after the colon. Transfer labels still use `EN: ` with a
space. Do not mix the two formats.

## Known risks

- **Enter suffix.** Many USB scanners send Enter after the URL. The scan
  box handles Enter. If a scanner does not send Enter, a short pause after
  a complete code also starts the lookup.
- **Keyboard layout.** A scanner in keyboard-wedge mode types as if it were
  a keyboard. If the OS layout is not US, letters in the URL can change
  and the 參考編號 will not match. Test in Notepad before reception day.
- **CJK handling.** The sticker uses a system Chinese font stack
  (`Noto Sans TC`, `PingFang TC`, `Microsoft JhengHei`). The QR is UTF-8.
  If a printer driver substitutes a Latin-only font, Chinese names can
  disappear even when the QR is correct. Print the test label first.
- **Ambiguous 提交編號.** Lookup by letter QR uses 參考編號, which is
  unique after the migration. Manual search by 提交編號 can still match
  more than one student. The page lists the matches and does not pick one.
- **Auth.** `/admin/*` is already gated by `proxy.ts`. `/staff/reception`
  is gated in the staff layout, because `proxy.ts` was not edited.
  Pending and signed-out users cannot use these pages.

## High-risk files

This change does not edit `proxy.ts`, `.env` files, `rls_setup.sql`,
`supabase_schema.sql`, or files under `migrations/`. Policy SQL for review
is only in `docs/reception-labels-migration.sql`.
