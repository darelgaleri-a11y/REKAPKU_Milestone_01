# REKAPKU — Milestone 01: Foundation

Implementasi awal aplikasi REKAPKU berdasarkan Project Design Pack v0.2.

## Milestone saat ini
M01 Foundation + M02 WhatsApp Import Engine.

## Milestone saat ini
M01 Foundation + M02 WhatsApp Import Engine.

## Yang sudah dibuat
- React + TypeScript + Vite.
- PWA manifest dan service worker melalui `vite-plugin-pwa`.
- IndexedDB lokal menggunakan Dexie.
- Dashboard profesional tanpa angka transaksi palsu.
- Master Unit Usaha: tambah, edit, cari, arsipkan/aktifkan.
- Alias unit digunakan oleh parser WhatsApp.
- Import WhatsApp melalui paste chat atau upload TXT.
- Preview, koreksi, bukti pesan sumber, deteksi duplikat/konflik, approve/reject.
- Kandidat yang disetujui masuk ledger lokal; LIBUR/TUTUP tidak menjadi transaksi Rp0.
- Indikator online/offline dan status database lokal.
- Struktur modul yang siap dikembangkan.

## Yang belum dibuat
- Parser WhatsApp.
- Input dan ledger transaksi.
- Laporan dan ekspor Excel.
- Analytics engine dan AI.
- Supabase, login, sinkronisasi cloud, dan multiuser.

Fitur tersebut sengaja belum diaktifkan. M01 fokus memastikan database lokal dan master data stabil terlebih dahulu.

## Persyaratan
- Node.js 20.19+ atau 22.12+.
- npm 10+.
- Browser modern yang mendukung IndexedDB dan Service Worker.

## Menjalankan aplikasi
```bash
npm install
npm run dev
```

## Build produksi
```bash
npm run build
npm run preview
```

## Menjalankan tes
```bash
npm test
```

## Menguji offline
1. Jalankan `npm run build`.
2. Jalankan `npm run preview`.
3. Buka URL lokal melalui browser.
4. Muat aplikasi sekali saat online.
5. Putuskan jaringan dan muat ulang halaman.
6. Coba buka menu Unit Usaha dan tambah data.
7. Data unit tetap berada di IndexedDB browser/perangkat yang sama.

Catatan: pada mode dev, service worker sengaja tidak diaktifkan. Pengujian offline dilakukan melalui hasil build/preview atau deployment HTTPS.

## Database lokal
Database bernama `rekapku-local`, dengan tabel:
- `businessUnits`
- `appSettings`

Data tidak otomatis terkirim ke server mana pun. Menghapus data browser dapat menghapus database lokal; buat fitur backup pada milestone berikutnya sebelum memakai aplikasi untuk pencatatan operasional.

## Struktur
```text
src/
  components/
  features/units/
  lib/db.ts
  types/
  App.tsx
  main.tsx
  styles.css
public/
  rekapku-icon.svg
```

## Catatan keamanan
- Belum ada autentikasi karena versi ini hanya database lokal satu perangkat.
- Jangan gunakan perangkat bersama tanpa kunci layar.
- Jangan memasukkan data transaksi operasional dalam versi ini sebelum backup/restore tersedia.
- Jangan menaruh secret API atau kredensial Supabase di frontend.

Lihat `docs/MILESTONE_02.md` untuk cakupan, batasan, dan skenario uji.

Lihat `docs/MILESTONE_02.md` untuk cakupan, batasan, dan skenario uji.

## Milestone 03
Transaction management, manual input, correction workflow, audit trail, soft delete, void, and period locking are implemented. See `docs/MILESTONE_03.md`.
