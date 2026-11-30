REKAPKU M07 - WhatsApp Uang Masuk Update
=========================================

Pembaruan ini menambahkan pembacaan laporan dengan format "List UANG MASUK".

File sumber yang diperbarui di dalam ZIP:
- src/features/whatsapp-import/parser.ts
- src/features/whatsapp-import/parser.test.ts

Satu skrip untuk memperbarui UI:
- apply-ui-update.mjs

Cara menerapkan:
1. Ekstrak ZIP ke komputer.
2. Salin folder src/ ke root repository REKAPKU_Milestone_01 dan izinkan
   penggantian dua file yang sama.
3. Salin apply-ui-update.mjs ke root repository.
4. Jalankan:
   node apply-ui-update.mjs
5. Jalankan:
   npm test
   npm run build

UI akan menampilkan rekomendasi unit yang belum terdaftar dan tombol
"Konfirmasi & buat unit". Unit hanya dibuat setelah tombol diklik. Setelah
unit dibuat, kandidat tetap belum menjadi transaksi sampai tombol Setujui
diklik.

Aturan parsing:
- Mengenali tanggal Indonesia, misalnya Senin, 30 November 2026.
- Mengenali baris unit bernomor.
- Menjumlahkan rincian seperti pagi + siang atau tunai + tabungan.
- Jika baris total tersedia, menggunakan total dan memeriksa kecocokannya
  dengan penjumlahan rincian agar tidak menghitung dua kali.
- Unit yang tidak terdaftar menjadi rekomendasi, bukan langsung dibuat.
- Format 320.00 ditafsirkan sebagai Rp320.000 dengan peringatan yang wajib
  diperiksa saat preview. Parser tidak menganggap format ini pasti benar.
- Baris unit kosong tetap ditampilkan sebagai laporan kosong, bukan transaksi.

Batasan:
- Tidak ada perubahan schema IndexedDB atau migration Supabase.
- Tidak ada perubahan M08.
- File parser dan test disusun berdasarkan source M07 pada branch main yang
  diperiksa. Jalankan seluruh test dan build sebelum deploy.
