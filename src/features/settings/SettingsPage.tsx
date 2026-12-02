import { useLiveQuery } from "dexie-react-hooks";
import { Cloud, Database, HardDrive, LockKeyhole, ShieldCheck } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import StatusPill from "../../components/StatusPill";
import { db } from "../../lib/db";
import { isCloudConfigured } from "../../lib/supabaseCloud";

export default function SettingsPage() {
  const counts = useLiveQuery(async () => {
    const [units, imports, candidates, transactions, audits] = await Promise.all([
      db.businessUnits.count(), db.whatsappImports.count(), db.importItems.count(),
      db.transactions.count(), db.auditLogs.count()
    ]);
    return { units, imports, candidates, transactions, audits };
  }, [], undefined);

  return (
    <>
      <PageHeader title="Pengaturan" description="Informasi penyimpanan, privasi, dan kesiapan layanan REKAPKU." />
      <div className="settings-grid">
        <section className="panel">
          <div className="panel-heading"><div><h2>Penyimpanan perangkat</h2><p>Database utama aplikasi</p></div><StatusPill tone="green">Aktif</StatusPill></div>
          <div className="setting-row"><span><Database size={19} /></span><div><b>IndexedDB (Dexie)</b><small>Transaksi, unit usaha, antrean impor, audit lokal, dan riwayat analisis disimpan pada browser ini.</small></div></div>
          <div className="setting-row"><span><HardDrive size={19} /></span><div><b>Jumlah data lokal</b><small>{counts ? `${counts.units} unit · ${counts.imports} sesi impor · ${counts.candidates} kandidat · ${counts.transactions} transaksi · ${counts.audits} catatan audit` : "Menghitung data…"}</small></div></div>
          <div className="setting-row"><span><LockKeyhole size={19} /></span><div><b>Perlindungan data</b><small>IndexedDB tidak otomatis terenkripsi. Kunci perangkat dan gunakan backup terenkripsi AES-256-GCM untuk file cadangan sensitif.</small></div></div>
        </section>

        <section className="panel">
          <div className="panel-heading"><div><h2>Layanan cloud</h2><p>Konfigurasi opsional Supabase</p></div><StatusPill tone={isCloudConfigured() ? "green" : "amber"}>{isCloudConfigured() ? "Terkonfigurasi" : "Belum dikonfigurasi"}</StatusPill></div>
          <div className="setting-row"><span><Cloud size={19} /></span><div><b>Sinkronisasi cloud</b><small>{isCloudConfigured() ? "URL dan publishable key ditemukan. Login dan profil organisasi tetap diperlukan sebelum sinkronisasi." : "Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY pada file .env lokal untuk mengaktifkan koneksi."}</small></div></div>
          <div className="setting-row"><span><ShieldCheck size={19} /></span><div><b>Cloud AI</b><small>Nonaktif sampai akun aktif dan owner/admin memberikan persetujuan organisasi. Teks chat mentah tidak dikirim ke AI.</small></div></div>
        </section>
      </div>

      <section className="panel settings-guidance">
        <h2>Catatan penggunaan</h2>
        <ul>
          <li>Data lokal tidak otomatis tersedia di browser atau perangkat lain.</li>
          <li>Buat backup secara berkala melalui menu Laporan & Backup. Simpan kata sandi backup terenkripsi secara terpisah.</li>
          <li>Restore akan mengganti data lokal saat ini. Buat backup baru sebelum melakukan restore.</li>
          <li>Sinkronisasi dan Cloud AI memerlukan proyek Supabase yang telah dikonfigurasi, migrasi database yang sudah diterapkan, serta pengujian staging.</li>
        </ul>
      </section>
    </>
  );
}
