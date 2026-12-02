# REKAPKU

Fondasi aplikasi rekap keuangan offline-first berbasis React, TypeScript, Vite, dan PWA. Fokus implementasi awal adalah impor WhatsApp.

## Jalankan lokal
Node.js 20+

```bash
npm install
npm run dev
npm test
npm run build
```

## WhatsApp-first
1. Tambahkan master unit dan alias.
2. Tempel daftar laporan atau ekspor chat.
3. Parser lokal mengenali tanggal Indonesia, daftar unit bernomor, rincian pemasukan/pengeluaran, nominal Rupiah, dan status khusus.
4. Periksa hasil parsing dan sumber pesan.
5. Nominal kosong tidak pernah dianggap nol; total eksplisit tidak dijumlahkan ulang dengan rincian.
6. Kandidat tetap harus ditinjau sebelum diproses lebih lanjut.

## Batasan produksi
Ini belum merupakan sistem produksi. Penyimpanan saat ini menggunakan localStorage browser, bukan database terenkripsi. Belum ada autentikasi, ledger transaksi/audit lengkap, backup/restore, sinkronisasi cloud, RLS, laporan, ekspor, atau AI. Jangan masukkan data keuangan sensitif/produksi sebelum kontrol tersebut tersedia dan diuji.
