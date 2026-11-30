# 04 — WIREFRAME & UI SPECIFICATION
Versi 0.2 — Professional Finance Dashboard

## 1. Arah visual
REKAPKU memakai gaya **modern financial workspace**: bersih, tenang, padat informasi tetapi tidak ramai. Prioritasnya keterbacaan angka dan status, bukan ornamen.

### Design tokens
| Token | Nilai | Pemakaian |
|---|---|---|
| Ink / Navy | `#142B45` | Sidebar, judul utama |
| Primary Blue | `#2F6FED` | CTA dan link |
| Teal | `#0F9D8A` | Pertumbuhan positif |
| Amber | `#D99022` | Perlu ditinjau |
| Red | `#D94B4B` | Penurunan/peringatan |
| Canvas | `#F4F7FB` | Latar aplikasi |
| Surface | `#FFFFFF` | Kartu dan panel |
| Border | `#E4EAF2` | Garis pemisah |
| Muted | `#718096` | Metadata |
| Radius | 12–16px | Kartu dan input |
| Spacing | kelipatan 4px | Konsistensi layout |

Tipografi: Inter atau system UI. Angka memakai tabular numerals. Gunakan whitespace yang cukup dan satu warna aksen utama.

## 2. Layout
- Desktop: sidebar 248px, topbar 72px, konten dengan lebar maksimum sekitar 1440px.
- Tablet: sidebar dapat diciutkan.
- Mobile: bottom navigation, kartu KPI dua kolom, tabel menjadi kartu.
- Header halaman berisi judul, deskripsi pendek, periode aktif, dan satu CTA utama.
- Semua status memakai label teks selain warna.

## 3. Navigasi
1. Dashboard
2. Import WhatsApp
3. Transaksi
4. Unit Usaha
5. Laporan
6. **AI Analisa**
7. Pengaturan

## 4. Dashboard
- KPI cards: Pemasukan, Pengeluaran, Selisih, Perlu Ditinjau.
- Grafik tren pendapatan.
- Peringkat/kontribusi unit.
- Panel ringkasan AI dengan 2–3 insight terpenting.
- Aktivitas terbaru dan status sync.
- Tombol CTA: `Analisa Periode Ini`.

## 5. AI Analisa Pendapatan — layar utama
### Header
Judul `AI Analisa Pendapatan`, penjelasan bahwa angka dihitung dari transaksi terverifikasi, pemilih periode, pemilih unit, tombol `Jalankan Analisa`.

### Ringkasan kinerja
- Total pendapatan periode.
- Perubahan vs periode pembanding.
- Rata-rata per hari aktif.
- Unit dengan kontribusi terbesar.

### Visualisasi
- Line chart pendapatan per hari/bulan.
- Bar chart kontribusi per unit.
- Perbandingan periode sekarang vs sebelumnya.
- Heatmap sederhana untuk hari dengan aktivitas tertinggi (opsional).

### Insight cards
Setiap kartu memiliki:
- jenis insight dan tingkat kepentingan;
- judul yang spesifik;
- ringkasan singkat;
- angka bukti;
- periode dan unit yang relevan;
- confidence/kualitas data;
- rekomendasi;
- tombol `Lihat data pendukung`.

Contoh kartu:
1. **Tren:** Pendapatan periode ini naik 8,4% dibanding periode sebelumnya.
2. **Anomali:** Pendapatan unit X turun 32% pada tanggal tertentu dibanding median hari sejenis.
3. **Kontribusi:** Dua unit menyumbang 61% total pendapatan.
4. **Kelengkapan:** Terdapat 4 hari tanpa laporan, sehingga perbandingan perlu kehati-hatian.
5. **Proyeksi:** Ditampilkan hanya jika data historis mencukupi.

### Transparansi
- Badge sumber: `Data transaksi terverifikasi`.
- Tampilkan rumus/angka dasar.
- Tampilkan keterbatasan.
- Tombol feedback `Bermanfaat` / `Tidak tepat`.
- Catatan: insight adalah alat bantu, bukan keputusan otomatis.

## 6. Import WhatsApp
- Paste chat / upload TXT.
- Catatan privasi dan ukuran file.
- Hasil parsing dalam tabel review.
- Source preview di panel samping.
- Peringatan duplikat, konflik, tanggal ambigu, alias tidak dikenal.
- CTA approval terpisah.

## 7. Input Manual
Form ringkas dengan tanggal, unit, jenis, nominal, kategori, metode, catatan. Nominal menggunakan format Rupiah dan validasi inline. Sediakan `Simpan & tambah lagi`.

## 8. Transaksi
Filter periode, unit, jenis, sumber, status. Kolom tanggal, unit, kategori, jenis, nominal, sumber, status. Detail memiliki bukti sumber dan audit trail.

## 9. Laporan
Pemilih periode dan unit, tab harian/bulanan/tahunan, tabel ringkasan, grafik, tombol export XLSX dan backup JSON.

## 10. Pengaturan
Profil, sesi perangkat, role, sinkronisasi, backup, retensi raw chat, pengaturan AI cloud, consent, dan kebijakan privasi.

## 11. Aksesibilitas
Kontras memadai, label form eksplisit, fokus keyboard terlihat, tombol minimal 44px, status bukan warna saja, tabel responsif, dan angka dapat dibaca screen reader.
