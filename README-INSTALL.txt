# REKAPKU — perbaikan error TransactionsPage

Paket ini berisi:
- `src/features/transactions/TransactionsPage.tsx` — versi yang dibetulkan dengan API `useLiveQuery` dua argumen, tipe hasil eksplisit, dan fallback array saat data masih dimuat.
- `package.json` — menambahkan `dexie-react-hooks` versi `^4.4.0`.

## Cara memasang di Windows

1. Ekstrak ZIP ke folder sementara.
2. Salin `src/features/transactions/TransactionsPage.tsx` ke lokasi yang sama di proyek REKAPKU (timpa file lama).
3. Tambahkan dependency berikut pada bagian `dependencies` di `package.json` proyek:

   ```json
   "dexie-react-hooks": "^4.4.0"
   ```

   Jangan mengganti seluruh `package.json` proyek jika ada dependency lain yang tidak tercantum pada file contoh paket ini.

4. Buka terminal pada folder proyek dan jalankan:

   ```powershell
   npm install dexie-react-hooks@4.4.0
   npm run typecheck
   npm run build
   ```

   File halaman ini sengaja memakai hanya dua argumen `useLiveQuery` agar sesuai dengan signature hook yang tersedia pada instalasi yang melaporkan error `Expected 1-2 arguments`.

   `npm install` akan memperbarui `package-lock.json` secara otomatis.

5. Jika VS Code masih menampilkan error lama setelah instalasi berhasil, jalankan `TypeScript: Restart TS Server` dari Command Palette, atau tutup dan buka kembali VS Code.

## Catatan kompatibilitas

Versi `dexie-react-hooks` 4.4.x memerlukan Dexie 4.2.x atau lebih baru. Lockfile repository yang diperiksa menggunakan Dexie 4.4.7, sehingga kompatibel. Sumber: https://www.npmjs.com/package/dexie-react-hooks

Paket ini adalah perbaikan untuk file halaman transaksi dan dependency terkait, bukan ZIP seluruh repository.
