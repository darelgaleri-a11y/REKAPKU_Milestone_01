# REKAPKU — AI Analysis duplicate insight ID fix

## Penyebab

`insightBuilder.ts` menghasilkan ID label yang stabil seperti `comparison-0`, `contribution-1`, dan `coverage-2`. Tetapi `analysisInsights` menggunakan `id` sebagai primary key global di IndexedDB.

Saat analisis dijalankan ulang, `bulkAdd()` mencoba memasukkan kembali primary key yang sama dan memicu `ConstraintError: Key already exists in the object store`.

## Perbaikan

Ganti file berikut di proyek REKAPKU:

`src/features/ai-analysis/analyticsRepository.ts`

dengan file dalam folder ZIP pada path yang sama.

File ini mengubah ID yang disimpan menjadi gabungan ID run dan ID insight, misalnya:

`<analysis-run-uuid>:comparison-0`

Dengan begitu:
- Insight yang sama dari analisis berbeda memiliki primary key berbeda.
- ID tetap konsisten dalam satu run.
- Riwayat insight lama yang memakai ID `comparison-0` tidak dihapus atau ditimpa.
- Feedback tetap merujuk ke primary key insight yang disimpan.

Juga disertakan `analyticsRepository.test.ts` dengan tes untuk memastikan ID antar-run tidak bertabrakan.

## Cara memasang (Windows)

1. Tutup Vite dengan `Ctrl+C`.
2. Backup file lama `src/features/ai-analysis/analyticsRepository.ts`.
3. Timpa file itu dengan file dari ZIP.
4. (Opsional tetapi disarankan) Timpa `analyticsRepository.test.ts` dengan file tes dari ZIP.
5. Jalankan:

```powershell
npm run test -- src/features/ai-analysis/analyticsRepository.test.ts
npm run typecheck
npm run build
```

Tidak perlu menghapus database browser, tidak perlu menghapus riwayat analisis lama, dan tidak perlu menjalankan migrasi Dexie untuk perbaikan ini.

Catatan: ZIP ini berisi patch file AI Analysis, bukan keseluruhan repository. Build penuh belum dijalankan pada komputer proyek lokal.
