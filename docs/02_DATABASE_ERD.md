# 02 — DATABASE DESIGN & ERD
Versi 0.2

## Prinsip
UUID untuk record offline, nominal Rupiah BIGINT, tanggal DATE, timestamp TIMESTAMPTZ, pemisahan sumber chat/kandidat/transaksi, audit append-only, tenant scope `organization_id`, serta versioning untuk sinkronisasi.

## ERD utama
```mermaid
erDiagram
 ORGANIZATIONS ||--o{ PROFILES : has
 ORGANIZATIONS ||--o{ BUSINESS_UNITS : owns
 BUSINESS_UNITS ||--o{ UNIT_ALIASES : has
 ORGANIZATIONS ||--o{ WHATSAPP_IMPORTS : receives
 WHATSAPP_IMPORTS ||--o{ SOURCE_MESSAGES : contains
 SOURCE_MESSAGES ||--o{ IMPORT_ITEMS : yields
 BUSINESS_UNITS ||--o{ IMPORT_ITEMS : maps
 BUSINESS_UNITS ||--o{ TRANSACTIONS : records
 IMPORT_ITEMS o|--o| TRANSACTIONS : approved_as
 TRANSACTIONS ||--o{ AUDIT_LOGS : changes
 ORGANIZATIONS ||--o{ ANALYSIS_RUNS : requests
 ANALYSIS_RUNS ||--o{ ANALYSIS_INSIGHTS : produces
 PROFILES ||--o{ ANALYSIS_RUNS : starts
```

## Entitas utama
- `organizations`: organisasi/tenant.
- `profiles`: profil user dan role.
- `business_units`: master unit.
- `unit_aliases`: variasi nama unit untuk parser.
- `whatsapp_imports`: sesi paste/upload, hash, versi parser, status.
- `source_messages`: pesan sumber, sender, timestamp, posisi baris, hash.
- `import_items`: kandidat parser dengan confidence dan status review.
- `transactions`: buku transaksi final.
- `audit_logs`: jejak perubahan append-only.
- `device_sessions`: perangkat dan pencabutan sesi.
- `period_locks`: periode laporan terkunci.
- `analysis_runs`: satu proses analisis, parameter periode/filter, engine/model, versi prompt, hash snapshot, status, dan ringkasan metrik.
- `analysis_insights`: insight per proses, tipe, judul, penjelasan, tingkat kepentingan, confidence, evidence JSON, rekomendasi, dan keterbatasan.

## Data dictionary tambahan AI
### analysis_runs
| Field | Tipe | Keterangan |
|---|---|---|
| id | UUID | ID analisis |
| organization_id | UUID | Tenant scope |
| requested_by | UUID | User peminta |
| period_start / period_end | DATE | Periode analisis |
| comparison_start / comparison_end | DATE | Periode pembanding |
| filters | JSONB | Filter unit/jenis |
| engine_type | TEXT | `local_rules`, `local_stats`, `cloud_llm` |
| model_name | TEXT | Nama model jika cloud |
| prompt_version | TEXT | Versi instruksi |
| dataset_hash | TEXT | Hash agregat input |
| status | TEXT | queued/running/completed/failed/insufficient_data |
| metrics_snapshot | JSONB | Agregat numerik yang dianalisis |
| created_at | TIMESTAMPTZ | Waktu analisis |

### analysis_insights
| Field | Tipe | Keterangan |
|---|---|---|
| id | UUID | ID insight |
| analysis_run_id | UUID | Relasi proses |
| insight_type | TEXT | trend/comparison/anomaly/contribution/coverage/forecast/recommendation |
| title | TEXT | Judul ringkas |
| summary | TEXT | Penjelasan |
| severity | TEXT | info/watch/important |
| confidence | NUMERIC | 0..1 |
| evidence | JSONB | Angka, periode, unit, perhitungan |
| recommendation | JSONB | Saran tindakan |
| limitations | TEXT | Keterbatasan |
| created_at | TIMESTAMPTZ | Waktu dibuat |

## Catatan desain
- Jangan menyimpan raw chat atau nomor pengirim di tabel analisis AI.
- `metrics_snapshot` hanya berisi agregat yang diperlukan.
- Insight harus bisa ditelusuri ke rentang periode dan filter yang digunakan.
- Hasil AI disimpan sebagai riwayat, bukan menggantikan laporan.
- Output model harus divalidasi terhadap schema sebelum disimpan.
- Untuk mode offline, tabel lokal yang setara dapat digunakan di IndexedDB.
