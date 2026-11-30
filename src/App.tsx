import { useEffect, useState } from "react";
import {
  Activity, BarChart3, Bell, Building2, ChevronDown, Cloud, CloudOff,
  Database, FileSpreadsheet, Home, Menu, MessageSquareText, Plus, Settings,
  ShieldCheck, Sparkles, Wifi, X
} from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, initializeLocalDatabase } from "./lib/db";
import UnitManager from "./features/units/UnitManager";
import WhatsAppImportPage from "./features/whatsapp-import/WhatsAppImportPage";
import TransactionsPage from "./features/transactions/TransactionsPage";
import ReportsPage from "./features/reports/ReportsPage";
import AIAnalysisPage from "./features/ai-analysis/AIAnalysisPage";
import SyncPage from "./features/sync/SyncPage";
import { getReportData } from "./features/reports/reportRepository";
import PageHeader from "./components/PageHeader";
import StatusPill from "./components/StatusPill";

type PageId = "dashboard" | "units" | "import" | "transactions" | "reports" | "ai" | "sync" | "settings";

const pageLabels: Record<PageId, string> = {
  dashboard: "Dashboard",
  units: "Unit Usaha",
  import: "Import WhatsApp",
  transactions: "Transaksi",
  reports: "Laporan",
  ai: "AI Analisa",
  sync: "Sinkronisasi Cloud",
  settings: "Pengaturan"
};

const navigation: { id: PageId; label: string; icon: typeof Home; group: string }[] = [
  { id: "dashboard", label: "Dashboard", icon: Home, group: "WORKSPACE" },
  { id: "import", label: "Import WhatsApp", icon: MessageSquareText, group: "WORKSPACE" },
  { id: "transactions", label: "Transaksi", icon: Activity, group: "WORKSPACE" },
  { id: "units", label: "Unit Usaha", icon: Building2, group: "WORKSPACE" },
  { id: "reports", label: "Laporan", icon: FileSpreadsheet, group: "WORKSPACE" },
  { id: "ai", label: "AI Analisa", icon: Sparkles, group: "WORKSPACE" },
  { id: "sync", label: "Sinkronisasi", icon: Cloud, group: "WORKSPACE" },
  { id: "settings", label: "Pengaturan", icon: Settings, group: "PREFERENCES" }
];

function PlaceholderPage({ page }: { page: Exclude<PageId, "dashboard" | "units" | "sync"> }) {
  const details: Record<typeof page, { title: string; description: string; icon: typeof Database; milestone: string }> = {
    import: {
      title: "Import WhatsApp",
      description: "Tempel chat atau unggah file TXT untuk diubah menjadi kandidat transaksi.",
      icon: MessageSquareText,
      milestone: "Milestone 02"
    },
    transactions: {
      title: "Transaksi",
      description: "Buku transaksi pemasukan dan pengeluaran seluruh unit usaha.",
      icon: Activity,
      milestone: "Milestone 03"
    },
    reports: {
      title: "Laporan",
      description: "Rekap harian, bulanan, tahunan, dan ekspor Excel.",
      icon: FileSpreadsheet,
      milestone: "Milestone 04"
    },
    ai: {
      title: "AI Analisa Pendapatan",
      description: "Analisis tren, kontribusi unit, anomali, dan kelengkapan laporan.",
      icon: Sparkles,
      milestone: "Milestone 05"
    },
    settings: {
      title: "Pengaturan",
      description: "Pengaturan aplikasi, backup, sinkronisasi, dan privasi.",
      icon: ShieldCheck,
      milestone: "Fondasi berikutnya"
    }
  };
  const item = details[page];
  const Icon = item.icon;
  return (
    <>
      <PageHeader title={item.title} description={item.description} />
      <section className="panel placeholder-panel">
        <div className="placeholder-icon"><Icon size={27} /></div>
        <StatusPill tone="blue">{item.milestone}</StatusPill>
        <h2>Modul ini belum diimplementasikan</h2>
        <p>Struktur navigasi sudah disiapkan. Fitur akan dibangun bertahap agar database dan alur kerjanya konsisten.</p>
      </section>
    </>
  );
}

function Dashboard({ onNavigate }: { onNavigate: (page: PageId) => void }) {
  const units = useLiveQuery(() => db.businessUnits.toArray(), [], []);
  const activeUnits = units.filter((unit) => unit.isActive);
  const lastUpdated = units
    .map((unit) => unit.updatedAt)
    .sort()
    .at(-1);
  const currentDate = new Date();
  const reportStart = `${currentDate.getFullYear()}-${String(currentDate.getMonth()+1).padStart(2,"0")}-01`;
  const reportEnd = `${currentDate.getFullYear()}-${String(currentDate.getMonth()+1).padStart(2,"0")}-${String(currentDate.getDate()).padStart(2,"0")}`;
  const monthReport = useLiveQuery(() => getReportData({ startDate: reportStart, endDate: reportEnd }), [reportStart, reportEnd], undefined);
  const reviewCount = useLiveQuery(() => db.importItems.where("reviewStatus").anyOf(["pending","needs_review"]).count(), [], 0);
  const money = (value:number) => new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(value);

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Pusat kendali pencatatan dan performa keuangan unit usaha."
        actions={
          <>
            <span className="period-label">Data lokal · Bulan berjalan</span>
            <button className="button primary" onClick={() => onNavigate("units")}>
              <Plus size={16} /> Tambah Unit
            </button>
          </>
        }
      />

      <div className="kpi-grid">
        <article className="kpi-card">
          <div className="kpi-label"><span>Total Pemasukan</span><span className="kpi-icon blue"><BarChart3 size={17} /></span></div>
          <strong className="kpi-value">{money(monthReport?.totals.income ?? 0)}</strong>
          <span className="kpi-foot">Bulan berjalan · transaksi terkonfirmasi</span>
        </article>
        <article className="kpi-card">
          <div className="kpi-label"><span>Total Pengeluaran</span><span className="kpi-icon amber"><Activity size={17} /></span></div>
          <strong className="kpi-value">{money(monthReport?.totals.expense ?? 0)}</strong>
          <span className="kpi-foot">Bulan berjalan · transaksi terkonfirmasi</span>
        </article>
        <article className="kpi-card">
          <div className="kpi-label"><span>Selisih Pemasukan</span><span className="kpi-icon teal"><ShieldCheck size={17} /></span></div>
          <strong className="kpi-value">{money(monthReport?.totals.net ?? 0)}</strong>
          <span className="kpi-foot">Bulan berjalan · bukan laba bersih</span>
        </article>
        <article className="kpi-card">
          <div className="kpi-label"><span>Perlu Ditinjau</span><span className="kpi-icon green"><Bell size={17} /></span></div>
          <strong className="kpi-value">{reviewCount.toLocaleString("id-ID")}</strong>
          <span className="kpi-foot">Kandidat impor WhatsApp menunggu pemeriksaan</span>
        </article>
      </div>

      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-heading">
            <div><h2>Aktivitas Pendapatan</h2><p>Tren harian bulan berjalan dari transaksi terkonfirmasi.</p></div>
            <StatusPill tone={monthReport?.totals.count ? "green" : "neutral"}>{monthReport?.totals.count ? `${monthReport.totals.count} transaksi` : "Belum ada data"}</StatusPill>
          </div>
          {monthReport?.daily.length ? <div className="dashboard-report-chart">
            {monthReport.daily.slice(-10).map((day) => {
              const max = Math.max(1, ...monthReport.daily.slice(-10).map((item) => item.income));
              return <div key={day.key} title={`${day.label}: ${money(day.income)}`}><span style={{height:`${Math.max(day.income ? 4 : 0, day.income/max*100)}%`}}/><small>{day.label.slice(8,10)}</small></div>;
            })}
          </div> : <div className="chart-empty"><div className="chart-empty-art"><div className="chart-line"><span /><span /><span /><span /><span /></div></div><h3>Belum ada transaksi terkonfirmasi</h3><p>Catat transaksi manual atau setujui hasil Import WhatsApp. Grafik akan diperbarui otomatis.</p><button className="button secondary" onClick={() => onNavigate("transactions")}>Buka Transaksi</button></div>}
        </section>

        <section className="panel">
          <div className="panel-heading">
            <div><h2>Performa Unit Usaha</h2><p>Kontribusi pemasukan pada bulan berjalan.</p></div>
            <StatusPill tone="green">M04</StatusPill>
          </div>
          <div className="unit-performance-list">
            {(monthReport?.units ?? []).filter((unit) => unit.income > 0).slice(0,5).map((unit) => <div key={unit.unitId}>
              <span><b>{unit.label}</b><small>{unit.count} transaksi</small></span><strong>{money(unit.income)}</strong>
              <i><span style={{width:`${Math.max(2,unit.contribution*100)}%`}}/></i>
            </div>)}
            {!monthReport?.units.some((unit) => unit.income > 0) ? <p className="muted-copy">Belum ada kontribusi pemasukan pada periode ini.</p> : null}
          </div>
          <div className="last-change">
            <span>Unit aktif · pembaruan master data</span>
            <b>{activeUnits.length} unit · {lastUpdated ? new Date(lastUpdated).toLocaleDateString("id-ID") : "Belum ada perubahan"}</b>
          </div>
        </section>
      </div>

      <section className="quick-actions">
        <div><span className="quick-icon"><Building2 size={18} /></span><span><b>Master Unit</b><small>Kelola nama dan alias unit</small></span><button onClick={() => onNavigate("units")}>Buka <ChevronDown size={14} /></button></div>
        <div><span className="quick-icon"><MessageSquareText size={18} /></span><span><b>Import WhatsApp</b><small>Tempel chat dan tinjau kandidat</small></span><button onClick={() => onNavigate("import")}>Buka <ChevronDown size={14}/></button></div>
        <div><span className="quick-icon"><FileSpreadsheet size={18} /></span><span><b>Laporan Keuangan</b><small>Rekap periode dan ekspor Excel</small></span><button onClick={() => onNavigate("reports")}>Buka <ChevronDown size={14}/></button></div>
      </section>
    </>
  );
}

export default function App() {
  const [page, setPage] = useState<PageId>("dashboard");
  const [online, setOnline] = useState(navigator.onLine);
  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const updateOnline = () => setOnline(navigator.onLine);
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    initializeLocalDatabase()
      .then(() => setDbReady(true))
      .catch((error: unknown) => setDbError(error instanceof Error ? error.message : "Database lokal gagal dibuka."));
    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, []);

  function navigate(next: PageId) {
    setPage(next);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const grouped = ["WORKSPACE", "PREFERENCES"] as const;

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileMenuOpen ? "mobile-open" : ""}`}>
        <div className="brand">
          <div className="brand-logo">R</div>
          <div><b>REKAPKU</b><small>FINANCE WORKSPACE</small></div>
          <button className="mobile-close" onClick={() => setMobileMenuOpen(false)} aria-label="Tutup menu"><X size={19} /></button>
        </div>
        <nav className="side-navigation">
          {grouped.map((group) => (
            <div className="nav-group" key={group}>
              <span className="nav-caption">{group}</span>
              {navigation.filter((item) => item.group === group).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    className={`nav-item ${page === item.id ? "active" : ""}`}
                    onClick={() => navigate(item.id)}
                  >
                    <Icon size={18} strokeWidth={1.9} />
                    <span>{item.label}</span>
                    {item.id === "ai" ? <span className="nav-new">AI</span> : null}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-storage"><Database size={16} /><span><b>Penyimpanan lokal</b><small>Data berada di perangkat ini</small></span></div>
          <div className="profile-row"><span className="profile-avatar">A</span><span><b>Administrator</b><small>Mode lokal</small></span><Settings size={16} /></div>
        </div>
      </aside>

      {mobileMenuOpen ? <button className="mobile-scrim" onClick={() => setMobileMenuOpen(false)} aria-label="Tutup menu" /> : null}

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button className="mobile-menu-button" onClick={() => setMobileMenuOpen(true)} aria-label="Buka menu"><Menu size={20} /></button>
            <div className="breadcrumb"><span>REKAPKU</span><b>/</b><strong>{pageLabels[page]}</strong></div>
          </div>
          <div className="topbar-right">
            <span className={`connection-pill ${online ? "online" : "offline"}`}>
              {online ? <Wifi size={14} /> : <CloudOff size={14} />}
              {online ? "Perangkat online" : "Mode offline"}
            </span>
            <span className={`db-pill ${dbReady ? "ready" : dbError ? "error" : ""}`}>
              <Database size={14} /> {dbReady ? "Database aktif" : dbError ? "Database error" : "Membuka database"}
            </span>
            <button className="top-icon" aria-label="Notifikasi" title="Notifikasi"><Bell size={17} /></button>
            <span className="top-avatar">A</span>
          </div>
        </header>

        <div className="page-content">
          {dbError ? <div className="global-error" role="alert">Database lokal tidak dapat dibuka: {dbError}</div> : null}
          {!dbReady && !dbError ? <div className="loading-strip">Menyiapkan database lokal...</div> : null}
          {page === "dashboard" ? <Dashboard onNavigate={navigate} /> : null}
          {page === "units" ? <UnitManager /> : null}
          {page === "import" ? <WhatsAppImportPage /> : null}
          {page === "transactions" ? <TransactionsPage /> : null}
          {page === "reports" ? <ReportsPage /> : null}
          {page === "ai" ? <AIAnalysisPage /> : null}
          {page === "sync" ? <SyncPage /> : null}
          {page !== "dashboard" && page !== "units" && page !== "import" && page !== "transactions" && page !== "reports" && page !== "ai" && page !== "sync" ? <PlaceholderPage page={page} /> : null}
        </div>
        <footer className="app-footer"><span>REKAPKU v0.7.0 · Milestone 07</span><span>Offline-first finance workspace</span></footer>
      </main>
    </div>
  );
}
