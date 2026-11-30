# REKAPKU — Milestone 07

REKAPKU adalah aplikasi PWA offline-first untuk pencatatan dan rekap keuangan unit usaha. Implementasi ini melanjutkan source kumulatif M01–M06, bukan proyek baru.

## Status milestone

| Milestone | Cakupan |
|---|---|
| M01 | PWA, IndexedDB, design system, master unit |
| M02 | Import WhatsApp, parser, preview, bukti sumber, approval |
| M03 | Ledger transaksi, input manual, koreksi, audit, soft delete, void, period lock |
| M04 | Dashboard, laporan harian/bulanan/tahunan, rekap unit/kategori, XLSX, backup/restore |
| M05 | Analytics engine lokal dan halaman AI Analysis |
| M06 | Cloud AI opsional, Supabase Auth, gateway dan consent |
| M07 | Security hardening, cloud sync, outbox, konflik dan sesi perangkat |
| M08 | UAT, audit akhir, dan release readiness |

## Fitur M04
- Dashboard KPI pemasukan, pengeluaran, selisih, dan impor yang perlu ditinjau.
- Tren pendapatan dan kontribusi unit.
- Laporan harian, bulanan, tahunan, per unit, per kategori, dan rincian transaksi.
- Filter periode dan unit usaha.
- Export Excel tujuh sheet.
- Backup database lokal ke JSON dengan checksum SHA-256, opsional terenkripsi AES-256-GCM.
- Restore dengan validasi, pratinjau jumlah record, dan konfirmasi sebelum penggantian data.

## Persyaratan
- Node.js 20.19+ atau 22.12+.
- npm 10+.
- Browser modern dengan IndexedDB, Blob, TextEncoder, dan Web Crypto API.

## Menjalankan
```bash
npm install
npm run dev
```

## Tes dan build
```bash
npm test
npm run build
npm run preview
```

## Catatan data dan privasi
- Database lokal berada di IndexedDB perangkat/browser yang digunakan.
- File backup dapat memuat raw chat WhatsApp, bukti sumber, transaksi, dan audit. Simpan file di tempat aman.
- Restore mengganti seluruh data lokal, bukan menggabungkannya. Buat backup terbaru sebelum restore.
- Selisih pemasukan-pengeluaran bukan laba bersih.
- Cloud AI opsional memerlukan Supabase dan Edge Function. Sinkronisasi unit/transaksi memerlukan migration 004–005, akun owner/admin, dan profil organisasi aktif.

## Struktur
- `src/features/transactions/` — ledger dan audit trail.
- `src/features/reports/` — agregasi, laporan, XLSX, backup, restore.
- `src/features/whatsapp-import/` — parser dan review impor.
- `src/lib/db.ts` — database lokal Dexie.
- `docs/MILESTONE_01.md` sampai `docs/MILESTONE_07.md` — catatan milestone.

Lihat `docs/MILESTONE_06.md` untuk rincian Cloud AI, konfigurasi Supabase, keamanan, pengujian, dan batasan verifikasi.

## Milestone 06 — Optional Cloud AI
Cloud AI is an explicit opt-in feature behind Supabase Auth, organization consent, a server-side Edge Function, minimized aggregate payloads, strict output validation, server history, and per-user usage limits. M07 adds tenant-secured ledger sync and explicit conflict resolution. See `docs/MILESTONE_06.md`, `docs/MILESTONE_07.md`, and `.env.example`.

## Milestone 07
Security hardening, tenant-scoped RLS, least-privilege grants, encrypted backup/restore,
security headers, CI quality gate, cloud sync unit/transaksi, outbox, conflict resolution,
dan device session management. Lihat `docs/MILESTONE_07.md` serta `docs/VERIFICATION_M07.md`.

## Milestone 08
UAT pada perangkat Android, staging verification, security test lintas organisasi, backup/restore drill,
dan release sign-off.
