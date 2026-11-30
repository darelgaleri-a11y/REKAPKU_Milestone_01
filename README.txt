REKAPKU M07 - WhatsApp Parser v0.4.0
=====================================

Penyebab hasil seperti screenshot:
Parser lama sudah pernah menyimpan sesi impor untuk teks laporan tersebut.
Ketika teks yang sama diimpor lagi, sistem membuka sesi lama berdasarkan
sourceHash. Akibatnya hasil parsing lama tetap terlihat walaupun parser baru
sudah memiliki dukungan format "List UANG MASUK".

Isi ZIP:
- apply-parser-v04.mjs

Skrip mengubah dua baris pada dua file:
1. src/features/whatsapp-import/parser.ts
   PARSER_VERSION dinaikkan dari 0.3.0 ke 0.4.0.
2. src/features/whatsapp-import/importRepository.ts
   sourceHash kini memasukkan PARSER_VERSION.

Dampak:
- Impor lama versi 0.3.0 tidak akan dibuka kembali oleh parser 0.4.0.
- Saat laporan ditempel dan diproses ulang, aplikasi membuat sesi impor
  baru dan menjalankan parser format "List UANG MASUK".
- Impor identik pada parser versi 0.4.0 berikutnya tetap terdeteksi sebagai
  duplikat, sehingga tidak membuat sesi berulang.
- Sesi lama tidak dihapus dan transaksi yang sudah tersimpan tidak diubah.
- Tidak mengubah desain UI atau schema IndexedDB.

Cara menerapkan:
1. Ekstrak ZIP.
2. Salin apply-parser-v04.mjs ke root repository (folder yang berisi package.json).
3. Jalankan: node apply-parser-v04.mjs
4. Jalankan: npm test
5. Jalankan: npm run build
6. Jika lolos, commit dan deploy ulang ke Vercel.

Setelah deployment:
- Buka REKAPKU.
- Buat impor baru dengan menempel ulang seluruh teks "List UANG MASUK".
- Jangan membuka sesi impor lama dari riwayat.
- Pastikan preview menampilkan 12 bagian unit dengan tanggal 30/11/2026.
- Periksa nominal dan rekomendasi unit baru sebelum menyetujui transaksi.

Catatan:
Perbaikan ini mengatasi penggunaan ulang sesi parser lama. Parser v0.3.0 yang
sudah ada di repository menangani struktur 12 bagian, subtotal rincian, dan
rekomendasi unit yang belum terdaftar. Build dan UAT tetap harus dijalankan
di proyek sebelum deploy.
