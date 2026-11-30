# 01 — RPD / PRD REKAPKU
Versi 0.2 | Status: baseline desain diperbarui

## 1. Ringkasan produk
REKAPKU adalah aplikasi rekap keuangan unit usaha berbasis PWA offline-first. Pengguna dapat menempelkan chat WhatsApp, mengimpor TXT, atau mencatat transaksi manual. Sistem mengurai data, menampilkan pratinjau, menyimpan transaksi yang disetujui, menyusun laporan Excel, dan menyediakan analisa pendapatan berbantuan AI.

## 2. Masalah yang diselesaikan
- Data pendapatan tersebar di chat WhatsApp.
- Rekap manual memakan waktu dan rawan salah.
- Laporan ganda, revisi, LIBUR/TUTUP, dan data kosong sulit dibedakan.
- Bukti sumber tidak selalu terhubung dengan angka.
- Pengguna membutuhkan analisa tren dan performa unit, bukan hanya total.
- Koneksi internet tidak selalu tersedia.

## 3. Tujuan
1. Mempercepat rekap chat dan input manual.
2. Menjaga keterlacakan setiap transaksi ke sumbernya.
3. Mengurangi kesalahan melalui validasi dan persetujuan.
4. Menyediakan laporan harian, bulanan, tahunan, dan per unit.
5. Menghasilkan analisa pendapatan yang dapat dijelaskan dan diverifikasi.
6. Tetap bisa mencatat dan melakukan analisis dasar saat offline.
7. Menyediakan ekspor XLSX dan backup/restore.
8. Menyiapkan sinkronisasi multi-perangkat dan multiuser.

## 4. Ruang lingkup MVP
### A. Dashboard
- Pemasukan, pengeluaran, dan selisih periode.
- Tren pendapatan.
- Performa unit usaha.
- Laporan yang perlu ditinjau.
- Status sinkronisasi.
- Ringkasan insight AI terbaru.

### B. Impor WhatsApp
- Tempel teks atau unggah TXT.
- Pecah pesan, deteksi tanggal laporan, unit, nominal, dan status khusus.
- Simpan bukti sumber dan posisi pesan.
- Tampilkan confidence, duplikat, dan konflik.
- Pengguna mengoreksi dan menyetujui sebelum masuk transaksi final.

### C. Input manual
- Tanggal, unit, jenis transaksi, kategori, nominal, metode pembayaran, catatan, dan bukti opsional.
- Draft dan final.
- Input cepat dan salin data hari sebelumnya sebagai bantuan, dengan konfirmasi.

### D. Master unit usaha
- Tambah, ubah, arsip unit.
- Alias nama untuk parser.
- Kategori, status aktif, dan urutan.

### E. Transaksi
- Filter tanggal, unit, jenis, sumber, dan status.
- Detail transaksi dan bukti sumber.
- Koreksi dengan alasan.
- Soft delete dan audit trail.

### F. Laporan dan ekspor
- Rekap harian, bulanan, tahunan, per unit, dan kategori.
- XLSX multi-sheet.
- Backup JSON.
- Filter periode dan unit.

### G. AI Analisa Pendapatan
- Ringkasan kinerja periode.
- Perbandingan dengan periode sebelumnya.
- Tren harian/bulanan.
- Kontribusi dan peringkat unit.
- Deteksi lonjakan atau penurunan tidak biasa.
- Deteksi hari/unit yang belum melapor.
- Proyeksi pendapatan hanya jika data historis memadai.
- Rekomendasi tindakan yang menyertakan bukti dan keterbatasan.
- Riwayat analisis dan feedback pengguna.

### H. Offline dan sinkronisasi
- IndexedDB sebagai database lokal.
- Outbox untuk perubahan yang belum tersinkron.
- Analisis statistik dasar berjalan lokal.
- AI generatif online opsional.
- Konflik transaksi tidak ditimpa diam-diam.

## 5. AI: batasan dan prinsip produk
- Perhitungan angka berasal dari analytics engine deterministik.
- LLM hanya menerima agregat yang sudah diminimalkan untuk menyusun penjelasan.
- Raw chat, nomor telepon, dan isi pesan WhatsApp tidak dikirim ke model.
- AI tidak mengubah ledger, tidak menyetujui impor, dan tidak mengeksekusi tindakan.
- Setiap insight wajib menunjukkan indikator, periode, bukti angka, dan tingkat keyakinan.
- Jika data tidak cukup, insight/proyeksi diberi status `insufficient_data`.
- AI bukan pengganti pemeriksa keuangan dan tidak boleh menyatakan pendapatan sebagai laba bersih.

## 6. Peran pengguna
MVP: Admin tunggal. Tahap berikutnya: Owner, Admin, Reviewer, Inputter, Viewer. Akses analisa AI mengikuti izin baca laporan keuangan; pengaturan AI cloud hanya dapat diubah admin/owner.

## 7. Functional requirements
| ID | Kebutuhan | Prioritas |
|---|---|---|
| FR-01 | Kelola unit dan alias | Must |
| FR-02 | Tempel chat WhatsApp | Must |
| FR-03 | Parse tanggal, unit, nominal, status | Must |
| FR-04 | Preview sebelum simpan | Must |
| FR-05 | Edit hasil parser | Must |
| FR-06 | Setiap transaksi impor memiliki bukti sumber | Must |
| FR-07 | Bedakan kosong, nol, LIBUR, TUTUP | Must |
| FR-08 | Deteksi duplikat dan konflik | Must |
| FR-09 | Input manual | Must |
| FR-10 | Laporan per periode dan unit | Must |
| FR-11 | Export XLSX | Must |
| FR-12 | Penyimpanan offline | Must |
| FR-13 | Backup dan restore | Must |
| FR-14 | Audit perubahan | Must |
| FR-15 | Ringkasan pendapatan AI berbasis agregat | Must |
| FR-16 | Perbandingan periode dan kontribusi unit | Must |
| FR-17 | Deteksi anomali dengan bukti | Should |
| FR-18 | Proyeksi pendapatan bersyarat | Could |
| FR-19 | AI cloud opt-in dengan minimisasi data | Should |
| FR-20 | Sinkronisasi cloud | Should |
| FR-21 | Multiuser dan role | Should |

## 8. Aturan bisnis
1. Tanggal laporan di isi chat dipakai bila dikenali; timestamp pesan tetap disimpan.
2. Tanggal tidak jelas masuk `NEEDS_REVIEW`.
3. Nominal Rupiah disimpan sebagai integer `BIGINT`.
4. Data kosong bukan nol.
5. LIBUR/TUTUP adalah status khusus, bukan transaksi Rp0.
6. Total dan rincian dibandingkan; selisih menjadi peringatan.
7. Kandidat duplikat ditandai, tidak otomatis dihapus.
8. Revisi untuk tanggal/unit sama ditampilkan sebagai konflik.
9. Koreksi menyimpan nilai lama, baru, pelaku, waktu, dan alasan.
10. Pendapatan bukan laba bersih.
11. Hasil parser wajib direview.
12. Insight AI tidak boleh mengubah data sumber.
13. Pertumbuhan persentase tidak dihitung jika periode pembanding bernilai nol; tampilkan `N/A`.
14. Proyeksi hanya boleh muncul jika cakupan dan jumlah periode memenuhi ambang yang ditetapkan.
15. Insight harus mengabaikan transaksi draft/void dan mengikuti filter organisasi/periode yang sama dengan laporan.

## 9. Kriteria penerimaan MVP
- Impor chat menghasilkan preview dan tidak auto-post.
- Semua hasil impor yang disetujui memiliki bukti sumber.
- Input, edit, dan baca transaksi dapat dilakukan offline.
- XLSX terbuka di Excel/LibreOffice.
- Backup JSON dapat dipulihkan.
- Dashboard dan AI analysis menggunakan agregat yang sama dengan laporan.
- Setiap insight AI memiliki evidence dan periode.
- AI tidak mengubah transaksi.
- Pengguna dapat menonaktifkan AI cloud.
- Tidak ada service-role key di frontend.

## 10. Rencana pengembangan
| Milestone | Hasil |
|---|---|
| M0 | Validasi contoh chat, unit, aturan laporan, dan kebutuhan analisis |
| M1 | PWA, IndexedDB, design system, master unit |
| M2 | Parser WhatsApp, preview, bukti sumber |
| M3 | Ledger, input manual, audit |
| M4 | Dashboard, laporan, XLSX |
| M5 | Analytics engine lokal dan halaman AI Analysis offline |
| M6 | AI cloud opt-in, Supabase Auth, PostgreSQL, RLS, sync |
| M7 | Hardening, evaluasi kualitas insight, UAT, release |

## 11. Indikator keberhasilan
- Waktu rekap berkurang minimal 60% pada format chat standar.
- Akurasi ekstraksi parser minimal 95% pada dataset uji yang disetujui.
- 100% transaksi hasil impor yang disetujui memiliki bukti.
- Perhitungan dashboard dan laporan konsisten.
- Insight AI dapat ditelusuri ke indikator agregat.
- Tidak ada kebocoran raw chat ke layanan AI.
- Backup/restore dan sync lulus pengujian.
