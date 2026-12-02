# 09 — AI ANALISA PENDAPATAN
Spesifikasi fitur | Versi 0.2

## 1. Tujuan
Membantu admin memahami apa yang terjadi pada pendapatan, unit mana yang berkontribusi, kapan terjadi perubahan tidak biasa, seberapa lengkap data laporan, dan tindakan apa yang layak diperiksa lebih lanjut.

Fitur ini bukan akuntan otomatis. Ia menganalisis data transaksi yang sudah diverifikasi dan menjelaskan temuannya.

## 2. Jenis analisis

### A. Ringkasan periode
- Total pemasukan.
- Total pengeluaran (jika modul pengeluaran digunakan).
- Selisih pemasukan-pengeluaran, bukan otomatis laba bersih.
- Rata-rata pendapatan per hari yang memiliki laporan.
- Jumlah hari/unit yang melapor dan belum melapor.

### B. Perbandingan periode
- Periode ini vs periode sebelumnya dengan panjang periode yang sama.
- Bulan ini vs bulan lalu.
- Tahun ini vs tahun lalu bila data tersedia.
- Perubahan nominal dan persentase.
- Jika nilai pembanding nol, tampilkan persentase `N/A`, bukan tak hingga.

Formula:
`growth_pct = ((current_total - previous_total) / previous_total) * 100`

### C. Tren
- Tren harian dan bulanan.
- Moving average sederhana.
- Hari dengan pendapatan tertinggi/terendah.
- Perubahan tren yang konsisten.
- Hindari menyimpulkan musiman dari data yang terlalu pendek.

### D. Kontribusi unit
- Total dan persentase kontribusi tiap unit.
- Peringkat unit.
- Konsentrasi pendapatan pada unit teratas.
- Perubahan kontribusi dari periode pembanding.
- Unit dengan tren naik/turun.

Formula:
`unit_share_pct = unit_total / organization_total * 100`

### E. Deteksi anomali
- Lonjakan atau penurunan dibanding baseline.
- Hari dengan nominal jauh dari median unit.
- Data duplikat atau revisi yang memengaruhi tren.
- Hari kosong yang berpotensi membuat penurunan tampak palsu.

Gunakan metode robust seperti median dan median absolute deviation (MAD), atau aturan ambang yang dapat dijelaskan. Jangan menyebut anomali sebagai kecurangan. Label yang disarankan: `perlu diperiksa`.

### F. Kelengkapan laporan
- Unit yang belum mengirim laporan.
- Hari yang tidak memiliki data.
- Status LIBUR/TUTUP dibedakan dari tidak melapor.
- Coverage dihitung dari hari yang memang diharapkan melapor, bukan semua tanggal kalender tanpa pengecualian.

### G. Proyeksi (tahap lanjutan)
- Proyeksi hanya muncul jika jumlah data historis memadai.
- Ambang awal yang disarankan: minimal 6 titik bulanan untuk proyeksi sederhana; 12 bulan atau lebih lebih baik untuk indikasi musiman.
- Tampilkan rentang/ketidakpastian, bukan satu angka pasti.
- Jika data tidak cukup atau banyak tanggal kosong, jangan tampilkan proyeksi.
- Proyeksi adalah perkiraan, bukan target atau jaminan.

## 3. Pemisahan analytics engine dan LLM
### Analytics engine
Menghitung semua angka, agregasi, growth, kontribusi, coverage, dan kandidat anomali. Keluaran dapat direproduksi dan diuji.

### AI explainer
Menerjemahkan agregat menjadi bahasa Indonesia yang ringkas:
- apa yang berubah;
- indikator yang mendukung;
- kemungkinan faktor yang perlu diperiksa;
- rekomendasi tindakan;
- batasan data.

AI tidak boleh membuat angka baru atau mengubah transaksi. Bila AI cloud tidak aktif, template lokal tetap menampilkan insight dasar.

## 4. Contoh output yang diharapkan
**Insight:** Pendapatan periode 1–30 November naik 8,4% dibanding 1–31 Oktober.

**Bukti:** Rp48.750.000 vs Rp44.980.000, selisih +Rp3.770.000.

**Interpretasi:** Kenaikan total terlihat pada agregat periode. Periksa kontribusi per unit untuk mengetahui sumber kenaikan; angka agregat saja belum membuktikan penyebab.

**Rekomendasi:** Tinjau unit dengan kenaikan terbesar dan pastikan kelengkapan laporan pada kedua periode.

**Keterbatasan:** Perbandingan dapat bias jika jumlah hari laporan berbeda atau ada revisi transaksi yang belum diselesaikan.

## 5. Workflow
1. Pengguna memilih periode dan unit.
2. Sistem mengambil transaksi `confirmed` sesuai filter.
3. Analytics engine membentuk metrics snapshot.
4. Sistem mendeteksi data kosong, konflik, dan kelengkapan.
5. Mode offline: local insight builder menyusun ringkasan berbasis template.
6. Mode cloud AI: setelah consent, data agregat diminimalkan dan dikirim melalui backend gateway.
7. Output divalidasi schema dan evidence.
8. Insight ditampilkan bersama sumber angka dan keterbatasan.
9. Pengguna memberi feedback.
10. Analysis run disimpan untuk histori.

## 6. Contoh kontrak output
```json
{
  "summary": "Pendapatan naik dibanding periode pembanding.",
  "insights": [
    {
      "type": "comparison",
      "title": "Pendapatan meningkat 8,4%",
      "severity": "info",
      "confidence": 0.94,
      "evidence": {
        "current_total": 48750000,
        "previous_total": 44980000,
        "delta": 3770000,
        "growth_pct": 8.4
      },
      "recommendation": "Periksa unit dengan kenaikan kontribusi terbesar.",
      "limitations": "Pastikan cakupan hari laporan antarperiode sebanding."
    }
  ]
}
```

## 7. Definisi confidence
Confidence bukan jaminan kebenaran. Nilainya mempertimbangkan:
- kelengkapan periode;
- jumlah titik data;
- konsistensi sumber;
- apakah konflik/revisi belum selesai;
- kecocokan angka output dengan metrics snapshot.

Jika kelengkapan data rendah, confidence turun dan insight diberi label `perlu kehati-hatian`.

## 8. Batasan dan larangan
- Jangan menyebut penurunan sebagai kerugian tanpa data biaya yang lengkap.
- Jangan menyebut anomali sebagai fraud/kecurangan.
- Jangan menyimpulkan penyebab dari korelasi saja.
- Jangan membuat proyeksi dari data yang terlalu sedikit.
- Jangan menyamakan hari tanpa laporan dengan pendapatan nol.
- Jangan menganalisis transaksi draft/void.
- Jangan mengirim raw chat ke model.
- Jangan membiarkan AI melakukan mutasi ledger.

## 9. Metrik kualitas
- Kesamaan angka insight dengan analytics engine: 100%.
- Insight numerik tanpa evidence: 0%.
- False positive anomali diukur dengan review admin.
- Pengguna dapat menandai insight salah/kurang relevan.
- Uji dengan data sintetis dan data nyata yang telah disamarkan.
