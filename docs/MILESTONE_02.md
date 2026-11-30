# Milestone 02 — WhatsApp Import Engine

## Implemented
- Paste chat WhatsApp and upload TXT (maximum 2 MB).
- Local-only parser, timestamp/sender splitting, multiline message support.
- Detect report date, unit aliases, Rupiah amount, income/expense hints, LIBUR and TUTUP.
- Separate import session, source messages, and review candidates in IndexedDB schema v2.
- Preview, confidence, warnings, evidence drill-down, and manual correction.
- Duplicate import and same date/unit duplicate/conflict hints; never silently deletes or overwrites.
- Explicit approve/reject workflow. Duplicate/conflict candidates require manual resolution.
- Only approved reported candidates create confirmed ledger transactions. LIBUR/TUTUP are not Rp0 transactions.
- Raw chat remains local and is not sent to AI or cloud.

## Limitations
- WhatsApp export formats vary; validate against sanitized real samples.
- Parser currently treats a multi-line message with one recognized unit as one report. Multiple amount values are flagged; the largest is used as a heuristic and must be reviewed.
- Multi-unit messages and unusual report layouts may need manual correction.
- No XLSX, analytics, cloud sync, or AI in M02.

## Run
```bash
npm install
npm test
npm run build
npm run dev
```

## Manual test
1. Add active units and aliases.
2. Paste a WhatsApp export or upload TXT.
3. Process and inspect preview.
4. Open source evidence and correct unit/date/status/amount.
5. Resolve duplicate/conflict warnings.
6. Approve a valid report and verify its ledger record.
7. Confirm LIBUR/TUTUP do not create zero-value transactions.
