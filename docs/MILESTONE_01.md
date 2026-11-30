# Milestone 01 — Foundation

## Tujuan
Membangun shell aplikasi offline-first yang dapat dipasang sebagai PWA, memiliki database lokal, dan menyediakan master unit usaha.

## Cakupan selesai
- [x] Bootstrap React, TypeScript, Vite.
- [x] Konfigurasi PWA dan manifest.
- [x] IndexedDB melalui Dexie.
- [x] Repository unit usaha.
- [x] Tambah, edit, pencarian, dan arsip unit.
- [x] Alias unit.
- [x] Dashboard profesional dengan empty states yang jujur.
- [x] Status jaringan dan database.
- [x] Tes unit repository.

## Keputusan
- Tidak mengisi contoh transaksi palsu.
- Tidak mengaktifkan fitur yang belum selesai; modul lain tampil sebagai placeholder.
- Unit diarsipkan, bukan dihapus, agar relasi transaksi di masa depan tidak rusak.
- Data tetap lokal; sinkronisasi cloud belum masuk M01.

## Kriteria penerimaan
- `npm run build` berhasil.
- `npm test` lulus.
- Master unit tersimpan di IndexedDB dan bertahan setelah reload.
- Nama unit duplikat ditolak tanpa membedakan kapitalisasi.
- Unit dapat diedit dan diarsipkan.
- Aplikasi dapat di-cache sebagai PWA setelah first load online.

## Risiko yang masih terbuka
- Belum ada backup/restore.
- IndexedDB tidak terenkripsi secara default.
- Belum diuji pada perangkat Android fisik.
- Service worker perlu diuji melalui HTTPS/preview build.
