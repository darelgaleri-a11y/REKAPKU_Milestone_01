# REKAPKU — Project Pack v0.2

Paket desain REKAPKU yang diperbarui dengan **AI Analisa Pendapatan** dan sistem desain UI yang lebih profesional.

## Pembaruan v0.2
- Modul AI Analisa Pendapatan: tren, perbandingan periode, kontribusi unit, anomali, kelengkapan laporan, dan proyeksi bersyarat.
- Analisis numerik dihitung secara deterministik; AI generatif hanya membantu menjelaskan temuan.
- Mode offline tetap menyediakan analisis statistik lokal. Analisis berbasis LLM online bersifat opsional dan memerlukan persetujuan.
- Raw chat WhatsApp, nomor telepon, dan isi pesan tidak dikirim ke AI. Analisis menggunakan agregat keuangan yang sudah diminimalkan.
- UI diperbarui dengan design system profesional, dashboard analitik, dan halaman AI Analysis.
- Database ditambah tabel `analysis_runs` dan `analysis_insights`.
- Security design diperbarui untuk risiko prompt injection, privasi AI, validasi output, dan audit analisis.

## Isi paket
- `docs/01_RPD_PRD.md` — kebutuhan produk dan rencana pengembangan.
- `docs/02_DATABASE_ERD.md` — model data dan ERD.
- `docs/03_ARCHITECTURE_TECH_STACK.md` — arsitektur offline-first dan integrasi AI.
- `docs/04_WIREFRAME_UI.md` — spesifikasi UI profesional.
- `docs/05_SECURITY_DESIGN.md` — desain keamanan.
- `docs/07_DECISIONS_AND_OPEN_QUESTIONS.md` — asumsi dan keputusan terbuka.
- `docs/08_IMPLEMENTATION_BACKLOG.md` — backlog implementasi.
- `docs/09_AI_REVENUE_ANALYSIS.md` — spesifikasi lengkap fitur analisa AI.
- `database/schema_postgres.sql` — skema PostgreSQL/Supabase baseline.
- `database/migrations/002_ai_analysis.sql` — migrasi tabel analisis AI.
- `diagrams/*.mmd` — diagram Mermaid.
- `prototype/rekapku-wireframe.html` — prototipe UI interaktif lokal.
- `tests/06_TEST_PLAN.md` — rencana pengujian.

## Cara melihat prototipe
Ekstrak ZIP lalu buka `prototype/rekapku-wireframe.html` di browser. Prototipe ini menampilkan contoh UI dan interaksi navigasi, tetapi belum terhubung ke database atau model AI produksi.

## Keputusan AI yang penting
1. Angka, agregasi, pertumbuhan, dan anomali dihitung oleh fungsi analitik yang dapat diuji, bukan diserahkan ke LLM.
2. AI menjelaskan hasil dan menyusun rekomendasi berdasarkan data yang disediakan.
3. AI tidak boleh mengubah, menghapus, atau membuat transaksi.
4. Jika data tidak cukup, sistem menyatakan analisis belum tersedia, bukan mengarang proyeksi.
5. Analisis cloud hanya berjalan setelah pengguna mengaktifkannya dan menyetujui pengiriman agregat data.
6. Hasil AI harus menunjukkan periode, indikator, bukti angka, keterbatasan, dan tingkat keyakinan.

## Status
Ini adalah paket desain dan prototipe. Belum merupakan aplikasi produksi, belum terhubung ke Supabase, dan belum terintegrasi dengan penyedia model AI.
