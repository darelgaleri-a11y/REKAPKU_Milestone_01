# REKAPKU — Supabase database typing fix

Patch ini ditujukan untuk 9 error TypeScript pada `src/features/sync/syncService.ts`.

## Akar masalah

`createClient()` pada `src/lib/supabaseCloud.ts` dibuat tanpa generic Database. Akibatnya, Supabase tidak mempunyai metadata tabel/RPC dan operasi `.from()` / `.rpc()` menghasilkan tipe `never` atau parameter `undefined`.

## Isi paket

- `database.types.ts` — tipe untuk `profiles`, `business_units`, `transactions`, `device_sessions`, `cloud_ai_consents`, dan RPC yang dipakai aplikasi.
- `apply-supabase-types.mjs` — script yang memperbarui import, alias tipe client, dan pemanggilan `createClient` agar seluruh aplikasi memakai `Database`.
- Definisi dibuat berdasarkan `database/schema_postgres.sql`, `supabase/migrations/003_cloud_ai_gateway.sql`, dan `supabase/migrations/005_cloud_sync.sql`.

## Cara memasang (Windows PowerShell)

1. Ekstrak ZIP.
2. Salin `database.types.ts` ke `src/lib/database.types.ts` di proyek.
3. Salin `apply-supabase-types.mjs` ke folder utama proyek (sejajar dengan `package.json`).
4. Buka terminal di folder utama proyek lalu jalankan:

```powershell
node .\apply-supabase-types.mjs
npm run typecheck
npm run build
```

Script memperbarui tiga bagian di `src/lib/supabaseCloud.ts`:
- Menghapus `@ts-ignore` lama dan mengimpor `Database`.
- Mengubah alias menjadi `ReturnType<typeof createClient<Database>>`, agar tipe tetap terbawa ke `getSupabaseClient()` dan semua pemanggilnya.
- Mengubah pembuatan client menjadi `createClient<Database>(...)`.

Script berhenti dengan pesan error jika bentuk source tidak cocok; ia tidak menimpa seluruh file.

## Jika masih ada error

- Pastikan `@supabase/supabase-js` sudah terpasang (`npm install @supabase/supabase-js`).
- Jalankan `TypeScript: Restart TS Server` di VS Code.
- Kirim output error terbaru secara lengkap. Jangan menambahkan `as any` pada operasi database untuk menutupi masalah tipe.

## Catatan verifikasi

ZIP dan script Node sudah diperiksa. Build/typecheck penuh belum dijalankan pada komputer lokal proyek.
