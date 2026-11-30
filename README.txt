REKAPKU M07 - Build Fix
=======================

Isi ZIP:
- apply-fix.mjs : skrip Node.js untuk memperbarui tiga file yang gagal build.

Cara pakai:
1. Ekstrak ZIP.
2. Salin apply-fix.mjs ke folder root repository REKAPKU_Milestone_01.
3. Pastikan folder root berisi package.json dan src/.
4. Jalankan:
   node apply-fix.mjs
5. Jalankan verifikasi:
   npm test
   npm run build
6. Jika build berhasil, commit perubahan dan biarkan Vercel deploy ulang.

Skrip hanya mengubah:
- src/features/reports/ReportsPage.tsx
- src/features/reports/backupService.ts
- src/features/whatsapp-import/WhatsAppImportPage.tsx

Skrip membuat salinan .bak sebelum menulis perubahan. Skrip juga melakukan
pemeriksaan semua potongan kode terlebih dahulu; jika salah satu potongan
tidak cocok dengan source yang ada, skrip berhenti tanpa mengubah file.

Perubahan memperbaiki import ikon yang tidak dipakai, bentuk transaksi Dexie,
tipe data restore/backup, dan BufferSource Web Crypto.

Tidak mengubah schema database, migration Supabase, konfigurasi environment,
atau pekerjaan M08.

Penting:
ZIP ini berisi skrip penerapan perubahan, bukan seluruh proyek. Terapkan hanya
pada repository yang sesuai dengan source yang diperiksa.
