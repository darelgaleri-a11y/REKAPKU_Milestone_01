import { useEffect, useState } from "react";
import { liveQuery } from "dexie";
import { Activity, ArrowDownRight, ArrowUpRight, CalendarDays, ClipboardCheck, FileSpreadsheet, MessageSquareText, Store, Wallet } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import { db } from "../../lib/db";
import { getReportData } from "../reports/reportRepository";

type Props = { onNavigate: (page: "import" | "transactions" | "reports" | "units") => void };
const today = () => {
  const value = new Date();
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
};
const money = (value: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
const dateLabel = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });

export default function DashboardPage({ onNavigate }: Props) {
  const endDate = today();
  const startDate = `${endDate.slice(0, 7)}-01`;
  const [report, setReport] = useState<Awaited<ReturnType<typeof getReportData>> | undefined>();
  const [pending, setPending] = useState(0);
  const [activeUnits, setActiveUnits] = useState(0);

  useEffect(() => {
    const reportSubscription = liveQuery(() => getReportData({ startDate, endDate })).subscribe(setReport);
    const pendingSubscription = liveQuery(() => db.importItems.where("reviewStatus").anyOf(["pending", "needs_review"]).count()).subscribe(setPending);
    const unitsSubscription = liveQuery(() => db.businessUnits.filter((unit) => unit.isActive).count()).subscribe(setActiveUnits);

    return () => {
      reportSubscription.unsubscribe();
      pendingSubscription.unsubscribe();
      unitsSubscription.unsubscribe();
    };
  }, [startDate, endDate]);

  const recent = report?.transactions.slice().reverse().slice(0, 8) ?? [];

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Pantau rekap keuangan dan aktivitas seluruh unit usaha dalam satu tempat."
        actions={
          <>
            <button className="button secondary" onClick={() => onNavigate("transactions")}><Wallet size={15} /> Transaksi</button>
            <button className="button primary" onClick={() => onNavigate("import")}><MessageSquareText size={15} /> Import WhatsApp</button>
          </>
        }
      />

      <div className="kpi-grid">
        <article className="kpi-card">
          <div className="kpi-label"><span>Pemasukan bulan ini</span><span className="kpi-icon green"><ArrowUpRight size={17} /></span></div>
          <strong className="kpi-value">{report ? money(report.totals.income) : "Memuat…"}</strong>
          <small className="kpi-foot">Transaksi terkonfirmasi · {dateLabel(startDate)} – {dateLabel(endDate)}</small>
        </article>
        <article className="kpi-card">
          <div className="kpi-label"><span>Pengeluaran bulan ini</span><span className="kpi-icon red"><ArrowDownRight size={17} /></span></div>
          <strong className="kpi-value">{report ? money(report.totals.expense) : "Memuat…"}</strong>
          <small className="kpi-foot">Transaksi terkonfirmasi</small>
        </article>
        <article className="kpi-card">
          <div className="kpi-label"><span>Selisih kas tercatat</span><span className="kpi-icon blue"><Activity size={17} /></span></div>
          <strong className="kpi-value">{report ? money(report.totals.net) : "Memuat…"}</strong>
          <small className="kpi-foot">Bukan perhitungan laba bersih</small>
        </article>
        <article className="kpi-card">
          <div className="kpi-label"><span>Menunggu pemeriksaan</span><span className="kpi-icon amber"><ClipboardCheck size={17} /></span></div>
          <strong className="kpi-value">{pending.toLocaleString("id-ID")}</strong>
          <small className="kpi-foot">Kandidat impor yang belum diselesaikan</small>
        </article>
      </div>

      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-heading">
            <div><h2>Transaksi terbaru</h2><p>Data terkonfirmasi pada bulan berjalan</p></div>
            <button className="text-button" onClick={() => onNavigate("transactions")}>Buka buku transaksi</button>
          </div>
          {recent.length ? (
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>Tanggal</th><th>Unit usaha</th><th>Jenis</th><th className="align-right">Nominal</th></tr></thead>
                <tbody>
                  {recent.map((row) => (
                    <tr key={row.id}>
                      <td>{dateLabel(row.date)}</td>
                      <td><strong>{row.unitName}</strong></td>
                      <td><span className={`status-pill ${row.type === "income" ? "green" : "amber"}`}>{row.type === "income" ? "Pemasukan" : "Pengeluaran"}</span></td>
                      <td className="align-right"><strong>{money(row.amount)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state compact"><div className="empty-icon"><FileSpreadsheet size={20} /></div><h3>Belum ada transaksi terkonfirmasi</h3><p>Impor laporan WhatsApp atau tambahkan transaksi manual untuk mulai membuat rekap.</p><button className="button primary" onClick={() => onNavigate("import")}>Mulai import</button></div>
          )}
        </section>

        <section className="panel dashboard-shortcuts">
          <div className="panel-heading"><div><h2>Ringkasan ruang kerja</h2><p>Status data lokal</p></div></div>
          <div className="shortcut-row"><span className="shortcut-icon"><Store size={17} /></span><span><b>Unit usaha aktif</b><small>Master data yang tersedia untuk pencatatan</small></span><strong>{activeUnits}</strong></div>
          <div className="shortcut-row"><span className="shortcut-icon"><CalendarDays size={17} /></span><span><b>Hari aktif bulan ini</b><small>Tanggal dengan transaksi terkonfirmasi</small></span><strong>{report?.totals.activeDays ?? "—"}</strong></div>
          <div className="shortcut-row"><span className="shortcut-icon"><ClipboardCheck size={17} /></span><span><b>Antrean review</b><small>Impor perlu diperiksa sebelum masuk buku kas</small></span><strong>{pending}</strong></div>
          <button className="button secondary full" onClick={() => onNavigate("units")}>Kelola unit usaha</button>
          <button className="button secondary full" onClick={() => onNavigate("reports")}>Laporan dan backup</button>
        </section>
      </div>

      <div className="footnote"><ShieldCheckIcon /> Angka dashboard hanya menghitung transaksi berstatus terkonfirmasi. Data impor yang belum disetujui, duplikat, dan konflik tidak dijumlahkan.</div>
    </>
  );
}

function ShieldCheckIcon() {
  return <span className="footnote-icon"><ClipboardCheck size={15} /></span>;
}
