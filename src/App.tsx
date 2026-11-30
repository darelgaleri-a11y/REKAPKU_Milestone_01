import { useEffect, useState } from "react";
import {
  Activity, BarChart3, Bell, Building2, ChevronDown, CloudOff,
  Database, FileSpreadsheet, Home, Menu, MessageSquareText, Plus, Settings,
  ShieldCheck, Sparkles, Wifi, X
} from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, initializeLocalDatabase } from "./lib/db";
import UnitManager from "./features/units/UnitManager";
import WhatsAppImportPage from "./features/whatsapp-import/WhatsAppImportPage";
import TransactionsPage from "./features/transactions/TransactionsPage";
import PageHeader from "./components/PageHeader";
import StatusPill from "./components/StatusPill";

type PageId = "dashboard" | "units" | "import" | "transactions" | "reports" | "ai" | "settings";

const pageLabels: Record<PageId, string> = {
  dashboard: "Dashboard",
  units: "Unit Usaha",
  import: "Import WhatsApp",
  transactions: "Transaksi",
  reports: "Laporan",
  ai: "AI Analisa",
  settings: "Pengaturan"
};

const navigation: { id: PageId; label: string; icon: typeof Home; group: string }[] = [
  { id: "dashboard", label: "Dashboard", icon: Home, group: "WORKSPACE" },
  { id: "import", label: "Import WhatsApp", icon: MessageSquareText, group: "WORKSPACE" },
  { id: "transactions", label: "Transaksi", icon: Activity, group: "WORKSPACE" },
  { id: "units", label: "Unit Usaha", icon: Building2, group: "WORKSPACE" },
  { id: "reports", label: "Laporan", icon: FileSpreadsheet, group: "WORKSPACE" },
  { id: "ai", label: "AI Analisa", icon: Sparkles, group: "WORKSPACE" },
  { id: "settings", label: "Pengaturan", icon: Settings, group: "PREFERENCES" }
];

function PlaceholderPage({ page }: { page: Exclude<PageId, "dashboard" | "units"> }) {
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

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Pusat kendali pencatatan dan performa keuangan unit usaha."
        actions={
          <>
            <span className="period-label">Data lokal · Semua periode</span>
            <button className="button primary" onClick={() => onNavigate("units")}>
              <Plus size={16} /> Tambah Unit
            </button>
          </>
        }
      />

      <div className="kpi-grid">
        <article className="kpi-card">
          <div className="kpi-label"><span>Total Pemasukan</span><span className="kpi-icon blue"><BarChart3 size={17} /></span></div>
          <strong className="kpi-value">Belum ada data</strong>
          <span className="kpi-foot">Menunggu transaksi pertama</span>
        </article>
        <article className="kpi-card">
          <div className="kpi-label"><span>Total Pengeluaran</span><span className="kpi-icon amber"><Activity size={17} /></span></div>
          <strong className="kpi-value">Belum ada data</strong>
          <span className="kpi-foot">Modul transaksi menyusul</span>
        </article>
        <article className="kpi-card">
          <div className="kpi-label"><span>Unit Usaha Aktif</span><span className="kpi-icon teal"><Building2 size={17} /></span></div>
          <strong className="kpi-value">{activeUnits.length}</strong>
          <span className="kpi-foot">{units.length} unit tersimpan di perangkat</span>
        </article>
        <article className="kpi-card">
          <div className="kpi-label"><span>Status Penyimpanan</span><span className="kpi-icon green"><Database size={17} /></span></div>
          <strong className="kpi-value">Lokal</strong>
          <span className="kpi-foot">IndexedDB · Offline-first</span>
        </article>
      </div>

      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-heading">
            <div><h2>Aktivitas Pendapatan</h2><p>Grafik akan tampil setelah transaksi mulai dicatat.</p></div>
            <StatusPill tone="neutral">Belum tersedia</StatusPill>
          </div>
          <div className="chart-empty">
            <div className="chart-empty-art">
              <div className="chart-line"><span /><span /><span /><span /><span /></div>
            </div>
            <h3>Belum ada transaksi untuk dianalisis</h3>
            <p>Tambahkan unit usaha terlebih dahulu. Setelah modul transaksi aktif, grafik pendapatan akan terisi otomatis.</p>
            <button className="button secondary" onClick={() => onNavigate("units")}>Kelola Unit Usaha</button>
          </div>
        </section>

        <section className="panel">
          <div className="panel-heading">
            <div><h2>Persiapan Sistem</h2><p>Fondasi yang sudah tersedia pada versi ini.</p></div>
            <StatusPill tone="green">M01</StatusPill>
          </div>
          <div className="check-list">
            <div><span className="check-mark">✓</span><span><b>Database lokal</b><small>IndexedDB melalui Dexie</small></span></div>
            <div><span className="check-mark">✓</span><span><b>Master unit usaha</b><small>Tambah, edit, arsip, dan alias</small></span></div>
            <div><span className="check-mark">✓</span><span><b>Offline app shell</b><small>PWA dan cache halaman aplikasi</small></span></div>
            <div><span className="pending-mark">○</span><span><b>Import WhatsApp</b><small>Direncanakan pada M02</small></span></div>
            <div><span className="pending-mark">○</span><span><b>Analisa AI</b><small>Setelah data transaksi tersedia</small></span></div>
          </div>
          <div className="last-change">
            <span>Perubahan master data terakhir</span>
            <b>{lastUpdated ? new Date(lastUpdated).toLocaleString("id-ID") : "Belum ada perubahan"}</b>
          </div>
        </section>
      </div>

      <section className="quick-actions">
        <div><span className="quick-icon"><Building2 size={18} /></span><span><b>Master Unit</b><small>Kelola nama dan alias unit</small></span><button onClick={() => onNavigate("units")}>Buka <ChevronDown size={14} /></button></div>
        <div><span className="quick-icon"><MessageSquareText size={18} /></span><span><b>Import WhatsApp</b><small>Modul berikutnya, M02</small></span><StatusPill tone="neutral">Segera</StatusPill></div>
        <div><span className="quick-icon"><Sparkles size={18} /></span><span><b>AI Analisa</b><small>Menunggu data transaksi</small></span><StatusPill tone="neutral">Segera</StatusPill></div>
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
          {page !== "dashboard" && page !== "units" && page !== "import" && page !== "transactions" ? <PlaceholderPage page={page} /> : null}
        </div>
        <footer className="app-footer"><span>REKAPKU v0.1.0 · Milestone 01</span><span>Offline-first finance workspace</span></footer>
      </main>
    </div>
  );
}
