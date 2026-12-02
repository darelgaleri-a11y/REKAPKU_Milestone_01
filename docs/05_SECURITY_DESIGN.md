# 05 — SECURITY DESIGN
Versi 0.2 — termasuk AI Analysis

## 1. Aset
Transaksi keuangan, raw chat WhatsApp, identitas pengguna, audit log, file backup, token, dataset agregat analisis, dan hasil insight AI.

## 2. Ancaman
- Perangkat hilang atau tidak terkunci.
- Pengambilalihan akun.
- XSS melalui teks chat.
- Akses lintas organisasi akibat RLS salah.
- Kebocoran service role key atau AI provider key.
- Raw chat terkirim ke penyedia AI.
- Prompt injection dari isi pesan.
- AI mengarang angka atau menyimpulkan sebab tanpa bukti.
- Output model berisi konten berbahaya atau format tidak valid.
- Backup tersebar.
- Konflik sync menimpa angka.

## 3. Autentikasi dan otorisasi
Gunakan Supabase Auth, MFA untuk owner/admin jika tersedia, pencabutan sesi, dan role server-side. RLS wajib pada semua tabel cloud. Role tidak dapat diubah sendiri oleh user. Hak baca AI mengikuti hak baca laporan. Pengaturan consent Cloud AI hanya owner/admin.

## 4. Perlindungan data lokal
IndexedDB tidak otomatis terenkripsi. Sarankan screen lock. Raw chat tidak disinkronkan ke cloud secara default. Pertimbangkan local vault AES-GCM melalui Web Crypto untuk mode sensitif. Backup sensitif dapat dienkripsi sebelum diunduh.

## 5. Keamanan input
Semua chat adalah input tidak tepercaya. Render plain text, jangan gunakan `innerHTML`, batasi ukuran file, validasi encoding, dan jangan pernah mengeksekusi isi file. Parser deterministik tidak menjalankan instruksi yang berasal dari chat.

## 6. AI data minimization
- Jangan kirim raw WhatsApp text, nomor telepon, nama pengirim, attachment, atau catatan bebas ke model.
- Kirim hanya agregat: periode, total pemasukan/pengeluaran, tren per tanggal, ringkasan per unit, coverage, dan indikator anomali yang diperlukan.
- Jika nama unit dianggap sensitif, gunakan label netral/ID dan lakukan pemetaan nama di client.
- Cloud AI nonaktif secara default.
- Sebelum aktivasi, tampilkan data apa yang dikirim, tujuan, provider, dan konsekuensi privasi.
- Simpan consent timestamp, user, policy version, dan scope.

## 7. AI prompt injection dan output validation
- Jangan memasukkan teks chat mentah ke prompt model.
- Perlakukan semua input model sebagai data, bukan instruksi.
- Model tidak mendapat akses SQL, tools, filesystem, atau fungsi mutasi transaksi.
- Backend memvalidasi output terhadap JSON schema ketat.
- Angka yang dihasilkan model dibandingkan dengan metrics snapshot yang dihitung server.
- Klaim numerik tanpa evidence ditolak.
- Rekomendasi harus berupa saran, tidak dieksekusi otomatis.
- Simpan model name, prompt version, dataset hash, dan waktu analisis.
- Sediakan tombol feedback dan laporan insight tidak tepat.

## 8. API dan secrets
Frontend hanya memakai Supabase publishable/anon key dengan RLS. Service role key dan AI provider key hanya di backend secret manager. Semua request memakai HTTPS. Terapkan rate limit, batas token, dan audit penggunaan. Jangan log raw chat atau payload sensitif.

## 9. Audit dan integritas
Audit log append-only. Perubahan transaksi menyimpan before/after, actor, timestamp, dan alasan. AI analysis run disimpan dengan periode, filter, engine, model, prompt version, dan dataset hash. AI tidak boleh mengubah transaksi atau audit log.

## 10. Backup dan sync
Backup eksplisit, cakupan terlihat, checksum, validasi versi, preview sebelum restore. Sync idempotent dan versioned. Konflik nominal ditampilkan dan diselesaikan oleh pengguna berwenang.

## 11. Checklist sebelum produksi
- [ ] RLS semua tabel aktif dan diuji lintas organisasi.
- [ ] Service role dan AI provider key tidak ada di bundle frontend.
- [ ] MFA admin/owner.
- [ ] XSS test pada chat.
- [ ] Raw chat tidak masuk payload AI.
- [ ] Cloud AI opt-in dan consent dapat dicabut.
- [ ] Output AI divalidasi schema dan evidence.
- [ ] Model tidak memiliki akses mutasi transaksi.
- [ ] Angka AI cocok dengan metrics snapshot.
- [ ] Rate limit dan budget penggunaan AI aktif.
- [ ] Audit analisis tersimpan.
- [ ] Backup/restore dan conflict sync diuji.
- [ ] CSP/security headers aktif.

## 12. Residual risk
Data lokal tetap berisiko bila perangkat tidak terlindungi. Analisis cloud menambah risiko pemrosesan pihak ketiga meskipun data diminimalkan; karena itu cloud AI harus opsional, transparan, dan dapat dinonaktifkan.
