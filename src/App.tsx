import { useEffect, useState } from "react";
import {
  BrainCircuit, ChevronRight, Cloud, Database, FileSpreadsheet,
  LayoutDashboard, Menu, MessageSquareText, Settings, ShieldCheck, Store,
  Wallet, X, ClipboardList
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import DashboardPage from "./features/dashboard/DashboardPage";
import WhatsAppImportPage from "./features/whatsapp-import/WhatsAppImportPage";
import TransactionsPage from "./features/transactions/TransactionsPage";
import UnitManager from "./features/units/UnitManager";
import ReportsPage from "./features/reports/ReportsPage";
import AIAnalysisPage from "./features/ai-analysis/AIAnalysisPage";
import SyncPage from "./features/sync/SyncPage";
import SettingsPage from "./features/settings/SettingsPage";
import { initializeAppDatabase } from "./lib/legacyMigration";

type PageId = "dashboard" | "import" | "transactions" | "units" | "reports" | "ai" | "sync" | "settings";
type NavItem = { id: PageId; label: string; icon: LucideIcon };
const navGroups: Array<{ label: string; items: NavItem[] }> = [
  {
    label: "OPERASIONAL",
    items: [
      { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
      { id: "import", label: "Import WhatsApp", icon: MessageSquareText },
      { id: "transactions", label: "Buku Transaksi", icon: ClipboardList },
      { id: "units", label: "Unit Usaha", icon: Store }
    ]
  },
  {
    label: "ANALISIS & DATA",
    items: [
      { id: "reports", label: "Laporan & Backup", icon: FileSpreadsheet },
      { id: "ai", label: "AI Analysis", icon: BrainCircuit },
      { id: "sync", label: "Sinkronisasi Cloud", icon: Cloud }
    ]
  },
  {
    label: "PREFERENSI",
    items: [{ id: "settings", label: "Pengaturan", icon: Settings }]
  }
];
const pageLabels = new Map(navGroups.flatMap((group) => group.items.map((item) => [item.id, item.label] as const)));
let startupPromise: ReturnType<typeof initializeAppDatabase> | null = null;

export default function App() {
  const [ready, setReady] = useState(false);
  const [bootError, setBootError] = useState("");
  const [page, setPage] = useState<PageId>("dashboard");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [migrationNotice, setMigrationNotice] = useState("");

  useEffect(() => {
    let active = true;
    startupPromise ??= initializeAppDatabase();
    void startupPromise.then((summary) => {
      if (!active) return;
      if (summary.legacyPayloadUnreadable) {
        setMigrationNotice("Data lama ditemukan tetapi formatnya tidak dapat dibaca. Data sumber di browser tidak dihapus; simpan cadangan sebelum melakukan perubahan lebih lanjut.");
      } else if (summary.legacyRowsMigrated > 0) {
        setMigrationNotice(`${summary.legacyRowsMigrated} baris data dari aplikasi lama berhasil dipindahkan ke antrean review. Tidak ada transaksi yang otomatis diposting.`);
      } else if (summary.defaultUnitsSeeded > 0) {
        setMigrationNotice(`${summary.defaultUnitsSeeded} unit usaha awal berhasil disiapkan.`);
      }
      setReady(true);
    }).catch((error: unknown) => {
      if (!active) return;
      setBootError(error instanceof Error ? error.message : "Database lokal tidak dapat dibuka.");
    });
    return () => { active = false; };
  }, []);

  function navigate(next: PageId) {
    setPage(next);
    setMobileOpen(false);
  }

  if (bootError) {
    return (
      <main className="app-init-state">
        <div className="app-init-card">
          <span className="brand-logo"><Wallet size={21} /></span>
          <h1>REKAPKU tidak dapat dimulai</h1>
          <p>Database lokal gagal disiapkan. Data lama tidak dihapus.</p>
          <div className="form-error" role="alert">{bootError}</div>
          <button className="button primary" onClick={() => window.location.reload()}>Coba lagi</button>
        </div>
      </main>
    );
  }

  if (!ready) {
    return (
      <main className="app-init-state">
        <div className="app-init-card">
          <span className="brand-logo"><Wallet size={21} /></span>
          <h1>REKAPKU</h1>
          <p>Menyiapkan database lokal dan memeriksa data sebelumnya…</p>
          <div className="loading-track"><span /></div>
        </div>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileOpen ? "mobile-open" : ""}`}>
        <div className="brand">
          <span className="brand-logo"><Wallet size={20} /></span>
          <span><b>REKAPKU</b><small>FINANCE WORKSPACE</small></span>
        </div>
        <nav className="side-navigation" aria-label="Navigasi utama">
          {navGroups.map((group) => (
            <div className="nav-group" key={group.label}>
              <div className="nav-caption">{group.label}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`nav-item ${page === item.id ? "active" : ""}`}
                    aria-current={page === item.id ? "page" : undefined}
                    onClick={() => navigate(item.id)}
                  >
                    <Icon size={17} />
                    <span>{item.label}</span>
                    {page === item.id ? <ChevronRight className="nav-arrow" size={14} /> : null}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-storage">
            <ShieldCheck size={18} />
            <span><b>Local-first aktif</b><small>Data utama tersimpan di perangkat</small></span>
          </div>
          <div className="profile-row">
            <span className="profile-avatar">RK</span>
            <span><b>Ruang kerja lokal</b><small>REKAPKU</small></span>
          </div>
        </div>
      </aside>

      {mobileOpen ? <button className="mobile-scrim" aria-label="Tutup menu" onClick={() => setMobileOpen(false)} /> : null}

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-button mobile-menu-button" type="button" aria-label={mobileOpen ? "Tutup menu" : "Buka menu"} onClick={() => setMobileOpen((value) => !value)}>
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
            <div className="breadcrumb">
              <span>REKAPKU</span><ChevronRight size={13} /><strong>{pageLabels.get(page)}</strong>
            </div>
          </div>
          <div className="topbar-right">
            <span className="db-pill"><Database size={14} /> Database lokal</span>
            <span className="top-avatar">RK</span>
          </div>
        </header>

        <div className="page-content">
          {migrationNotice ? <div className="form-notice global-notice" role="status">{migrationNotice}</div> : null}
          {page === "dashboard" ? <DashboardPage onNavigate={navigate} /> : null}
          {page === "import" ? <WhatsAppImportPage /> : null}
          {page === "transactions" ? <TransactionsPage /> : null}
          {page === "units" ? <UnitManager /> : null}
          {page === "reports" ? <ReportsPage /> : null}
          {page === "ai" ? <AIAnalysisPage /> : null}
          {page === "sync" ? <SyncPage /> : null}
          {page === "settings" ? <SettingsPage /> : null}
        </div>
      </main>
    </div>
  );
}
