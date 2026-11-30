# Milestone 04 — Dashboard, Reporting, XLSX, Backup & Restore

## Scope implemented
- Dashboard KPI cards: pemasukan, pengeluaran, selisih, dan kandidat impor yang perlu ditinjau.
- Dashboard trend pendapatan dan kontribusi pemasukan per unit untuk bulan berjalan.
- Report filters: rentang tanggal, unit usaha, preset bulan ini/bulan lalu/tahun ini/semua data.
- Daily, monthly, yearly, per-unit, category, and transaction-detail reports.
- Aggregates only include confirmed, positive, non-archived transactions.
- Draft, void, archived, and out-of-range transactions are excluded.
- Per-unit contribution is calculated from the same filtered income denominator.
- Safe-integer overflow checks prevent silent precision loss in JavaScript numbers.
- Multi-sheet XLSX workbook: Ringkasan, Harian, Bulanan, Tahunan, Per Unit, Kategori, Transaksi. Transaction sheet includes import-item and source-message references.
- JSON backup includes all local tables, including source evidence, import data, transactions, audit logs, and period locks.
- Backup checksum uses SHA-256.
- Restore validates schema, row shapes, duplicate IDs, and checksum before showing a preview.
- Restore replaces all local records atomically after explicit user confirmation.

## Business rules
1. Reports and dashboard use the same `getReportData` deterministic aggregator.
2. Only `confirmed` transactions are included.
3. Soft-deleted transactions and `void`/`draft` records are excluded.
4. Amounts remain integer Rupiah values; no float currency calculations are used.
5. Selisih is pemasukan minus pengeluaran, not net profit.
6. Growth/projection/AI analysis are outside M04 and belong to M05.
7. Backup is sensitive: it can include raw WhatsApp text and source messages. Store it securely.
8. Restore is a replacement operation, not a merge. The user must review counts and confirm.

## Tests added
- Report period and grouping calculations.
- Exclusion of draft, void, archived, and out-of-range records.
- Unit filter consistency.
- Invalid period validation.
- Safe-integer aggregate overflow rejection.
- Backup creation and checksum validation.
- Backup tampering detection.
- Invalid row rejection.
- Atomic replacement restore behavior.

## Run
```bash
npm install
npm test
npm run build
npm run dev
```

## Limitations / verification
- Runtime dependency installation was unavailable in the current build environment, so the full React/Vite build and Vitest suite could not be executed here.
- XLSX package structure is validated separately with an OOXML reader; browser download interaction still requires a browser test.
- Backup/restore is local-only. No cloud storage or sync is implemented.
- Restore supports the current local database schema version 3 only.
- The dashboard review count is a count of pending/needs-review import candidates, not a count of transactions.
