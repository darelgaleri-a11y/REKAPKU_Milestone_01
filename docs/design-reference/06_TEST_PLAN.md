# 06 — TEST PLAN
Versi 0.2

## Parser WhatsApp
Uji timestamp/sender, multiline, variasi alias, format Rupiah, LIBUR/TUTUP/kosong, total vs rincian, tanggal berbeda dari timestamp, revisi, chat non-keuangan, dan baris tidak dikenal.

## Database/transaksi
Uji pemasukan/pengeluaran, nominal negatif, unit tidak aktif, duplikasi import item, audit edit/koreksi/void, soft delete, restore, period lock, dan isolasi tenant.

## Offline/PWA
Uji first load online, reopen offline, input offline, reload, upgrade schema/cache, quota penuh, dan export lokal.

## Analytics engine
- Total pemasukan cocok dengan query transaksi terkonfirmasi.
- Growth cocok dengan formula dan pembanding sama panjang.
- Pembagi nol menghasilkan N/A.
- Kontribusi unit totalnya 100% (dengan toleransi pembulatan).
- Draft/void tidak masuk agregasi.
- Hari LIBUR/TUTUP dibedakan dari tidak melapor.
- Anomali diuji pada data sintetis dengan lonjakan/penurunan buatan.
- Proyeksi ditolak jika jumlah titik data kurang.
- Hasil konsisten antara dashboard dan laporan.

## AI explainer
- Output sesuai JSON schema.
- Angka output sama dengan metrics snapshot.
- Insight tanpa evidence ditolak.
- Raw chat/nomor telepon tidak ada di payload.
- Prompt injection dalam teks chat tidak berpengaruh karena teks mentah tidak dikirim.
- Model tidak dapat memanggil fungsi mutasi.
- Cloud AI tidak berjalan tanpa consent.
- Kegagalan provider menghasilkan fallback lokal.
- Klaim sebab-akibat dan klaim fraud ditolak atau dikoreksi.

## Sinkronisasi
Uji sync normal, koneksi putus, retry, duplikasi operasi, perubahan dua perangkat, conflict resolution, logout dan revoke device.

## Export/backup
Uji periode kosong, semua unit, satu unit, nominal besar, karakter khusus, XLSX di Excel/LibreOffice, JSON restore, file korup, dan preview sebelum overwrite.

## Security
Uji RLS lintas organisasi, role matrix, self-promotion, XSS, file besar, secret leakage, consent AI, output AI tidak valid, rate limit, dan audit.

## UAT
Gunakan chat yang disamarkan. Admin memeriksa tanggal, unit, nominal, bukti, revisi, laporan Excel, dan apakah insight AI benar-benar didukung angka.
