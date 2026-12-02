# WhatsApp report parser — numbered daily list

Contoh acuan: laporan **List UANG MASUK** dengan tanggal Indonesia dan daftar unit bernomor.

## Format yang didukung
- Header laporan menentukan jenis uang masuk/uang keluar.
- Tanggal dengan nama bulan Indonesia, misalnya `rabu, 02 Desember 2026`.
- Baris unit bernomor, dengan nominal pada baris yang sama atau rincian di bawahnya.
- Rincian menggunakan tanda `-` dan pemisah `:` atau `=`.
- Baris `total`/ `jumlah` menjadi nilai utama dan tidak dijumlahkan ulang bersama rincian.
- Jika tidak ada total, seluruh rincian yang terisi dijumlahkan.
- Jika rincian belum lengkap, nominal agregat dibiarkan kosong dan diberi peringatan.
- Nominal kosong tidak pernah diubah menjadi nol.
- Nama unit yang belum cocok dengan master tetap ditampilkan, tetapi belum dapat disetujui sebelum dipetakan ke master.

## Contoh aturan hitung
- KANTIN MINUM PUTRA: pagi 2.000.000 + siang 1.350.000, total eksplisit 3.350.000 → transaksi kandidat Rp3.350.000, rincian tetap disimpan.
- LONDRY PUTRA: tunai 100.000 + tabungan 260.000 tanpa total → transaksi kandidat Rp360.000, rincian tetap disimpan.
- LONDRY PUTRI: tunai kosong + tabungan kosong → nominal null, bukan Rp0.

## Catatan
Parser tetap menghasilkan kandidat untuk pemeriksaan manual. Uji regresi harus dilanjutkan dengan contoh laporan tersamarkan dari variasi tanggal, nama unit, revisi, dan format nominal.
