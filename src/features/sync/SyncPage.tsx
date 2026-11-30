import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { AlertTriangle, CheckCircle2, Cloud, CloudOff, Laptop, RefreshCw, ShieldCheck, Smartphone, Unplug, UploadCloud, DownloadCloud } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import StatusPill from "../../components/StatusPill";
import { db } from "../../lib/db";
import { cloudSignIn, cloudSignOut, getCloudStatus, isCloudConfigured, type CloudStatus } from "../../lib/supabaseCloud";
import {
  getLocalSyncMetadata, listDeviceSessions, listSyncConflicts, resolveBusinessUnitConflict,
  resolveTransactionConflict, revokeDeviceSession, runCloudSync
} from "./syncService";
import type { DeviceSession, SyncConflict, SyncSummary } from "./syncTypes";

const dateTime = (value: string | null) => value ? new Date(value).toLocaleString("id-ID") : "Belum pernah";
const money = (value: unknown) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value ?? 0));

export default function SyncPage() {
  const [status, setStatus] = useState<CloudStatus | null>(null);
  const [devices, setDevices] = useState<DeviceSession[]>([]);
  const [syncResult, setSyncResult] = useState<SyncSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [online, setOnline] = useState(navigator.onLine);
  const conflicts = useLiveQuery(() => listSyncConflicts(), [], [] as SyncConflict[]);
  const metadata = useLiveQuery(() => getLocalSyncMetadata(), [], { lastSyncedAt: null, pending: 0, conflicts: 0 });
  const unitsCount = useLiveQuery(() => db.businessUnits.count(), [], 0);
  const transactionCount = useLiveQuery(() => db.transactions.count(), [], 0);

  async function refreshStatus() {
    try {
      const next = await getCloudStatus();
      setStatus(next);
      if (next.authenticated) setDevices(await listDeviceSessions());
      else setDevices([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Status cloud gagal dibaca.");
    }
  }
  useEffect(() => {
    void refreshStatus();
    const onlineHandler = () => setOnline(navigator.onLine);
    window.addEventListener("online", onlineHandler);
    window.addEventListener("offline", onlineHandler);
    return () => {
      window.removeEventListener("online", onlineHandler);
      window.removeEventListener("offline", onlineHandler);
    };
  }, []);

  async function signIn() {
    setBusy(true); setError(""); setNotice("");
    try {
      await cloudSignIn(email, password);
      setPassword("");
      await refreshStatus();
      setNotice("Login cloud berhasil.");
    } catch (e) { setError(e instanceof Error ? e.message : "Login gagal."); }
    finally { setBusy(false); }
  }
  async function signOut() {
    setBusy(true); setError("");
    try {
      await cloudSignOut();
      await db.appSettings.delete("sync.deviceSessionId");
      setStatus(await getCloudStatus()); setDevices([]);
      setNotice("Logout berhasil. Data lokal tetap tersedia.");
    }
    catch (e) { setError(e instanceof Error ? e.message : "Logout gagal."); }
    finally { setBusy(false); }
  }
  async function sync() {
    setBusy(true); setError(""); setNotice(""); setSyncResult(null);
    try {
      const result = await runCloudSync();
      setSyncResult(result);
      setNotice("Sinkronisasi selesai. Konflik tidak ditimpa otomatis.");
      await refreshStatus();
    } catch (e) { setError(e instanceof Error ? e.message : "Sinkronisasi gagal."); }
    finally { setBusy(false); }
  }
  async function resolve(conflict: SyncConflict, choice: "local" | "remote") {
    setBusy(true); setError(""); setNotice("");
    try {
      if (conflict.entityType === "transaction") await resolveTransactionConflict(conflict.id, choice);
      else await resolveBusinessUnitConflict(conflict.id, choice);
      setNotice(choice === "local" ? "Versi perangkat ini dipertahankan di cloud." : "Versi cloud diterapkan ke perangkat ini.");
      await refreshStatus();
    } catch (e) { setError(e instanceof Error ? e.message : "Konflik gagal diselesaikan."); }
    finally { setBusy(false); }
  }
  async function revoke(session: DeviceSession) {
    if (!window.confirm(`Cabut akses perangkat "${session.device_label || session.id}"?`)) return;
    setBusy(true); setError("");
    try {
      await revokeDeviceSession(session.id);
      setDevices(await listDeviceSessions());
      setNotice("Sesi perangkat dicabut. Perangkat tersebut tidak dapat melakukan sinkronisasi baru melalui sesi ini.");
    } catch (e) { setError(e instanceof Error ? e.message : "Pencabutan perangkat gagal."); }
    finally { setBusy(false); }
  }

  return <>
    <PageHeader title="Sinkronisasi Cloud" description="Sinkronkan unit dan transaksi antarperangkat dengan pemeriksaan versi dan antrean konflik." actions={<StatusPill tone={online ? "green" : "amber"}>{online ? "Online" : "Offline"}</StatusPill>} />
    {error ? <div className="form-error" role="alert">{error}</div> : null}
    {notice ? <div className="form-notice" role="status">{notice}</div> : null}

    <section className="panel sync-status-panel">
      <div className="panel-heading"><div><h2><Cloud size={17}/> Koneksi Supabase</h2><p>Data lokal tetap dapat digunakan saat tidak ada internet.</p></div><StatusPill tone={status?.authenticated ? "green" : "neutral"}>{status?.authenticated ? "Terhubung" : "Belum login"}</StatusPill></div>
      {!isCloudConfigured() ? <div className="sync-info warning"><AlertTriangle size={17}/><span><b>Konfigurasi belum tersedia.</b> Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY pada .env.local lalu restart aplikasi.</span></div> : null}
      {status?.authenticated ? <div className="sync-account-row"><span><b>{status.email}</b><small>Role: {status.role} · Organisasi: {status.organizationId}</small></span><button className="button secondary" onClick={() => void signOut()} disabled={busy}><Unplug size={14}/> Logout</button></div> :
        <div className="sync-login-grid">
          <label className="field"><span>Email</span><input type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} placeholder="email@domain.com"/></label>
          <label className="field"><span>Password</span><input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Password Supabase"/></label>
          <button className="button primary" disabled={busy || !online || !isCloudConfigured()} onClick={() => void signIn()}>Login Cloud</button>
        </div>
      }
      <div className="sync-safety-note"><ShieldCheck size={15}/><span>Chat WhatsApp mentah, nomor pengirim, dan bukti pesan tidak disinkronkan. Sinkronisasi hanya mengirim master unit dan transaksi yang diperlukan.</span></div>
    </section>

    <div className="sync-stat-grid">
      <article className="kpi-card"><span>Unit lokal</span><b>{unitsCount}</b></article>
      <article className="kpi-card"><span>Transaksi lokal</span><b>{transactionCount}</b></article>
      <article className="kpi-card"><span>Antrean tertunda</span><b>{metadata.pending}</b></article>
      <article className="kpi-card"><span>Konflik terbuka</span><b>{conflicts.length}</b></article>
    </div>

    <section className="panel sync-run-panel">
      <div className="panel-heading"><div><h2><RefreshCw size={17}/> Sinkronisasi perangkat</h2><p>Sinkronisasi memakai nomor versi. Perubahan bersamaan masuk antrean konflik, bukan ditimpa diam-diam.</p></div></div>
      <div className="sync-run-row">
        <div><small>Sinkronisasi terakhir</small><b>{dateTime(metadata.lastSyncedAt)}</b></div>
        <button className="button primary" disabled={busy || !online || !status?.authenticated || !["owner","admin"].includes(status.role ?? "")} onClick={() => void sync()}>{busy ? <RefreshCw size={14} className="spin"/> : <Cloud size={14}/>} Sinkronkan sekarang</button>
      </div>
      {syncResult ? <div className="sync-result-grid">
        <span><UploadCloud size={15}/> Dikirim <b>{syncResult.pushed}</b></span>
        <span><DownloadCloud size={15}/> Diterima <b>{syncResult.pulled}</b></span>
        <span><AlertTriangle size={15}/> Konflik <b>{syncResult.conflicts}</b></span>
        <span><CheckCircle2 size={15}/> Gagal <b>{syncResult.failed}</b></span>
      </div> : null}
      {!online ? <p className="sync-muted"><CloudOff size={14}/> Koneksi offline. Perubahan tetap tersimpan lokal dan dapat disinkronkan saat online.</p> : null}
      {status?.authenticated && !["owner","admin"].includes(status.role ?? "") ? <p className="sync-muted"><ShieldCheck size={14}/> Sinkronisasi tulis saat ini hanya tersedia untuk akun owner/admin.</p> : null}
      <p className="sync-muted">Cakupan M07: master unit dan transaksi. Raw chat, file lampiran, dan riwayat analisis lokal tidak dikirim ke cloud.</p>
    </section>

    {conflicts.length ? <section className="panel sync-conflict-panel"><div className="panel-heading"><div><h2><AlertTriangle size={17}/> Konflik yang perlu diputuskan</h2><p>Pilih satu versi untuk dipertahankan. Pilihan ini akan dicatat melalui versi server.</p></div><StatusPill tone="amber">{conflicts.length} konflik</StatusPill></div>
      <div className="sync-conflict-list">{conflicts.map(conflict=><article key={conflict.id}>
        <div className="sync-conflict-title"><b>{conflict.entityType === "transaction" ? "Transaksi" : "Unit usaha"}</b><small>{conflict.entityId}</small></div>
        {conflict.entityType === "transaction" ? <div className="sync-conflict-compare">
          <div><small>Versi perangkat</small><b>{money(conflict.localData.amount)}</b><span>{String(conflict.localData.reportDate ?? "")} · {String(conflict.localData.transactionType ?? "")}</span></div>
          <div><small>Versi cloud</small><b>{money(conflict.remoteData.amount)}</b><span>{String(conflict.remoteData.occurred_on ?? "")} · {String(conflict.remoteData.type ?? "")}</span></div>
        </div> : <p>Nama lokal: {String(conflict.localData.name ?? "")} · Nama cloud: {String(conflict.remoteData.name ?? "")}</p>}
        <div className="sync-conflict-actions">
          <button className="button secondary" disabled={busy} onClick={()=>void resolve(conflict,"remote")}>Pakai versi cloud</button>
          <button className="button primary" disabled={busy} onClick={()=>void resolve(conflict,"local")}>Pakai versi perangkat</button>
        </div>
      </article>)}</div>
    </section> : null}

    <section className="panel sync-devices-panel"><div className="panel-heading"><div><h2><Smartphone size={17}/> Perangkat terdaftar</h2><p>Cabut sesi perangkat yang tidak lagi digunakan.</p></div></div>
      {devices.length ? <div className="sync-device-list">{devices.map(device=><div key={device.id}>
        <span className="sync-device-icon">{device.device_label?.toLowerCase().includes("android") ? <Smartphone size={17}/> : <Laptop size={17}/>}</span>
        <span className="sync-device-name"><b>{device.device_label || "Perangkat tanpa nama"}</b><small>Terakhir aktif: {dateTime(device.last_seen_at)}</small></span>
        <StatusPill tone={device.revoked_at ? "red" : "green"}>{device.revoked_at ? "Dicabut" : "Aktif"}</StatusPill>
        {!device.revoked_at ? <button className="button danger-outline" disabled={busy} onClick={()=>void revoke(device)}>Cabut</button> : null}
      </div>)}</div> : <p className="sync-muted">Belum ada perangkat cloud terdaftar.</p>}
    </section>
  </>;
}
