# 03 — ARCHITECTURE & TECH STACK
Versi 0.2 — Offline-first dengan AI analysis layer

## 1. Arsitektur
PWA offline-first. IndexedDB menjadi penyimpanan lokal. Analitik numerik berjalan melalui analytics engine deterministik. AI generatif merupakan lapisan penjelas opsional, bukan sumber angka utama.

```mermaid
flowchart TB
 U[Admin / Petugas] --> PWA[PWA UI]
 PWA --> PARSER[WhatsApp Parser]
 PWA --> MANUAL[Manual Entry]
 PARSER --> REVIEW[Preview & Approval]
 MANUAL --> DOMAIN[Domain Rules]
 REVIEW --> DOMAIN
 DOMAIN --> REPO[Repository Layer]
 REPO --> IDB[(IndexedDB)]
 REPO --> OUTBOX[Sync Outbox]
 IDB --> AGG[Analytics Aggregator]
 AGG --> RULES[Local Rules & Statistics]
 RULES --> INSIGHT[Insight Builder]
 AGG --> MIN[Data Minimizer]
 MIN --> CONSENT{Cloud AI enabled?}
 CONSENT -- No --> LOCAL[Local Explanation Templates]
 CONSENT -- Yes --> API[Backend AI Gateway]
 API --> LLM[LLM Provider]
 LLM --> VALID[Schema & Evidence Validator]
 VALID --> INSIGHT
 INSIGHT --> UI[AI Analysis UI]
 OUTBOX --> SYNC[Sync Engine]
 SYNC --> PG[(Supabase PostgreSQL)]
```

## 2. Lapisan aplikasi
1. Presentation: halaman, komponen, tabel, grafik, insight cards.
2. Application: use case impor, approval, transaksi, laporan, analisa, ekspor, sinkronisasi.
3. Domain: aturan keuangan, status laporan, deduplikasi, konflik, perhitungan.
4. Analytics: agregasi, perbandingan, tren, anomali, kelengkapan, proyeksi.
5. AI Gateway: minimisasi data, persetujuan, provider adapter, output validation.
6. Data: IndexedDB/Dexie dan Supabase adapters.
7. Infrastructure: PWA, Service Worker, Auth, logging, backup.

## 3. Tech stack
| Area | Pilihan | Fungsi |
|---|---|---|
| Frontend | React + TypeScript + Vite | Aplikasi utama |
| UI | Tailwind CSS + komponen reusable | Design system responsif |
| Charts | Recharts | Tren dan perbandingan |
| PWA | vite-plugin-pwa + Workbox | App shell offline |
| Local DB | Dexie.js / IndexedDB | Database lokal |
| Parser | TypeScript rule-based | Ekstraksi chat offline |
| Validation | Zod | Validasi data dan output AI |
| Analytics | TypeScript domain services | Kalkulasi yang deterministik |
| Cloud DB/Auth | Supabase | PostgreSQL, Auth, RLS |
| AI Gateway | Supabase Edge Function atau backend terkontrol | Menyimpan secret dan memanggil model |
| Excel | SheetJS (`xlsx`) | XLSX multi-sheet |
| Testing | Vitest, Testing Library, Playwright | Unit, UI, E2E |
| CI | GitHub Actions | lint, test, build |

## 4. Pemisahan perhitungan dan AI
**Analytics engine** menghitung total, rata-rata, growth, kontribusi unit, coverage, tren, dan kandidat anomali. Hasilnya harus dapat diuji dengan angka yang sama tanpa LLM.

**AI explainer** menerima agregat yang telah diminimalkan, lalu menyusun:
- ringkasan bahasa Indonesia;
- kemungkinan penyebab yang ditandai sebagai hipotesis, bukan fakta;
- rekomendasi tindakan;
- keterbatasan data.

Model tidak boleh menghitung ulang angka dari raw ledger, menjalankan SQL, mengubah transaksi, atau melakukan aksi.

## 5. Mode offline dan online
### Offline
- Pencatatan dan laporan dasar tetap berjalan.
- Tren, perbandingan, kontribusi, dan anomali sederhana dihitung lokal.
- Insight ditampilkan menggunakan template penjelasan lokal.
- Fitur cloud AI diberi status tidak tersedia saat offline.

### Online
- Pengguna mengaktifkan Cloud AI dan menyetujui pengiriman data agregat.
- Backend AI Gateway memverifikasi user, role, tenant, consent, dan batas penggunaan.
- Hanya agregat yang diperlukan dikirim ke model.
- Output divalidasi terhadap schema dan bukti angka.
- Hasil disimpan sebagai `analysis_run` dan `analysis_insights`.

## 6. Guardrails AI
- Tidak ada raw WhatsApp text, nomor telepon, atau identitas pengirim dalam payload model.
- Tidak ada tool/action untuk mengubah ledger.
- Model tidak diberi akses database langsung.
- Output wajib JSON schema dan dicek server.
- Angka pada narasi harus cocok dengan `metrics_snapshot`.
- Insight tanpa evidence ditolak atau ditandai tidak tervalidasi.
- Prompt injection dari teks chat dicegah dengan tidak mengirim teks chat ke model.
- Analisis hanya memakai transaksi `confirmed`, tidak termasuk `draft` dan `void`.

## 7. Strategi konflik sync
Setiap record memiliki UUID dan version. Update mengirim base version. Jika versi server lebih baru, tampilkan konflik. Nominal tidak menggunakan last-write-wins diam-diam. Hasil analisis menyimpan dataset hash agar dapat diketahui data mana yang dianalisis.

## 8. Struktur folder
```text
src/
  app/
  components/
  features/
    dashboard/
    whatsapp-import/
    transactions/
    business-units/
    reports/
    ai-analysis/
    settings/
  domain/
  analytics/
    aggregations/
    comparisons/
    anomaly/
    forecasting/
    insight-builder/
  ai/
    gateway/
    prompts/
    schemas/
    validators/
  infrastructure/
    db/
    sync/
    parser/
    export/
    auth/
```

## 9. Deployment
- Frontend PWA di hosting HTTPS.
- Supabase dev/staging/production terpisah.
- AI provider key hanya berada di backend secret manager.
- Semua perubahan schema melalui migration versioned.
- Analisis cloud dinonaktifkan secara default sampai consent diberikan.
