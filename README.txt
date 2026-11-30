REKAPKU M07 - Fix sourceHash unique index
=========================================

File pengganti:
src/features/whatsapp-import/importRepository.ts

Penyebab:
- sourceHash adalah unique index di IndexedDB.
- Kode sebelumnya menemukan impor yang sama, tetapi tetap mencoba insert
  record baru dengan sourceHash yang sama.
- IndexedDB menolak insert tersebut dengan ConstraintError.

Perbaikan:
- Jika konten sama sudah pernah diimpor, buka kembali sesi lama beserta
  source messages dan import items-nya.
- Tidak membuat record duplikat.
- Menangani dua impor identik yang masuk hampir bersamaan.
- Tidak mengubah schema IndexedDB atau menghapus unique index.

Cara memasang:
1. Ekstrak ZIP.
2. Salin folder src/ ke root repository, timpa file yang sama.
3. Jalankan npm test.
4. Jalankan npm run build.
5. Jika keduanya lolos, commit dan deploy ulang.

Data IndexedDB lama tidak perlu dihapus.
Impor identik akan membuka sesi lama, bukan membuat sesi baru.
Build belum dijalankan di lingkungan proyek pengguna.
