# 07 — KEPUTUSAN AWAL & PERTANYAAN TERBUKA
Versi 0.2

## Keputusan baseline
| Area | Keputusan |
|---|---|
| Platform | PWA Android + desktop |
| Pola | Offline-first |
| Database lokal | IndexedDB via Dexie |
| Database online | Supabase PostgreSQL |
| Frontend | React + TypeScript + Vite |
| Parser | Rule-based TypeScript |
| Export | XLSX multi-sheet |
| AI angka | Analytics engine deterministik |
| AI penjelasan | Local templates + cloud LLM opsional |
| Cloud AI | Opt-in, data agregat saja |
| UI | Professional finance workspace |
| Pengguna awal | Admin tunggal, role disiapkan |

## Hal yang perlu divalidasi
1. Daftar final unit usaha dan alias.
2. Contoh chat WhatsApp dari beberapa petugas.
3. Apakah pencatatan mencakup pendapatan saja atau pengeluaran juga.
4. Apakah Laundry Tunai dan Tabungan menjadi komponen terpisah.
5. Perlakuan status LIBUR/TUTUP.
6. Satu admin atau multiuser sejak awal.
7. Raw chat hanya lokal atau metadata/bukti terpilih boleh disinkronkan.
8. Format Excel final.
9. Apakah AI cloud boleh diaktifkan untuk agregat keuangan.
10. Apakah nama unit boleh dikirim ke provider AI atau perlu diganti label anonim.
11. Periode minimal yang tersedia untuk analisa tren/proyeksi.
12. Indikator bisnis yang dianggap penting oleh pengelola.

## Prinsip wajib
- Data kosong bukan Rp0.
- Parser tidak auto-post.
- Konflik angka harus terlihat.
- Pendapatan bukan laba bersih.
- AI tidak mengubah ledger.
- AI tidak boleh mengarang angka atau sebab.
- Raw chat tidak dikirim ke model.
- Service role dan AI provider key tidak pernah berada di browser.
