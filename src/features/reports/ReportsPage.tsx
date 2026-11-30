import { useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Archive, BarChart3, CalendarDays, Download, FileSpreadsheet, RefreshCw, ShieldCheck, Table2, Wallet, X } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import StatusPill from "../../components/StatusPill";
import { db } from "../../lib/db";
import { createBackupPayload, decryptBackupText, encryptBackupPayload, getBackupCounts, parseBackupText, restoreBackupPayload, type BackupPayload } from "./backupService";
import { downloadBlob, safeFilename } from "./download";
import { getReportData, type ReportBucket, type ReportData } from "./reportRepository";
import { createXlsxBlob } from "./xlsxExport";

type TabId = "daily" | "monthly" | "yearly" | "units" | "categories" | "transactions";
const tabs: {id:TabId;label:string}[] = [
  {id:"daily",label:"Harian"},{id:"monthly",label:"Bulanan"},{id:"yearly",label:"Tahunan"},
  {id:"units",label:"Per unit"},{id:"categories",label:"Kategori"},{id:"transactions",label:"Rincian transaksi"}
];
const money=(value:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(value);
const today=()=>{
  const d=new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
};
const firstOfMonth=()=>`${today().slice(0,7)}-01`;
const lastMonthStart=()=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-1);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-01`;};
const lastMonthEnd=()=>{const d=new Date();d.setDate(0);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;};
const dateLabel=(date:string)=>new Date(`${date}T00:00:00`).toLocaleDateString("id-ID",{day:"2-digit",month:"short",year:"numeric"});

function SummaryCard({label,value,foot,icon,kind="default"}:{label:string;value:string;foot:string;icon:ReactNode;kind?:string}) {
  return <article className="kpi-card report-kpi"><div className="kpi-label"><span>{label}</span><span className={`kpi-icon ${kind}`}>{icon}</span></div><strong className="kpi-value">{value}</strong><span className="kpi-foot">{foot}</span></article>;
}
function BucketTable({rows}:{rows:ReportBucket[]}) {
  if(!rows.length) return <div className="empty-state compact"><div className="empty-icon"><Table2 size={20}/></div><h3>Belum ada data pada periode ini</h3><p>Ubah rentang tanggal atau catat transaksi terkonfirmasi.</p></div>;
  return <div className="report-table-wrap"><table className="report-table"><thead><tr><th>Periode / Kelompok</th><th>Pemasukan</th><th>Pengeluaran</th><th>Selisih</th><th>Transaksi</th></tr></thead><tbody>{rows.map(row=><tr key={row.key}><td><b>{row.label}</b></td><td className="positive-number">{money(row.income)}</td><td className="negative-number">{money(row.expense)}</td><td className="net-number">{money(row.net)}</td><td>{row.count}</td></tr>)}</tbody></table></div>;
}
function TrendChart({data}:{data:ReportData}) {
  const rows = data.daily.length > 35 ? data.monthly.slice(-12) : data.daily.slice(-14);
  const max=Math.max(1,...rows.flatMap(r=>[r.income,r.expense]));
  if(!rows.length) return <div className="report-chart-empty">Grafik akan tampil setelah ada transaksi terkonfirmasi.</div>;
  return <div className="trend-chart">
    <div className="trend-legend"><span><i className="legend-income"/> Pemasukan</span><span><i className="legend-expense"/> Pengeluaran</span><small>{data.daily.length>35?"12 bulan terakhir":"14 hari terakhir"}</small></div>
    <div className="trend-bars">{rows.map(row=><div className="trend-group" key={row.key} title={`${row.label}: pemasukan ${money(row.income)}, pengeluaran ${money(row.expense)}`}>
      <div className="trend-columns"><span className="trend-bar income" style={{height:`${Math.max(row.income?3:0,row.income/max*100)}%`}}/><span className="trend-bar expense" style={{height:`${Math.max(row.expense?3:0,row.expense/max*100)}%`}}/></div>
      <small>{row.label.length===10?row.label.slice(8,10):row.label}</small>
    </div>)}</div>
  </div>;
}
function TransactionTable({data}:{data:ReportData}) {
  if(!data.transactions.length) return <div className="empty-state compact"><div className="empty-icon"><Wallet size={20}/></div><h3>Belum ada transaksi</h3><p>Rincian transaksi akan muncul di sini.</p></div>;
  return <div className="report-table-wrap"><table className="report-table transaction-detail-table"><thead><tr><th>Tanggal</th><th>Unit</th><th>Jenis</th><th>Kategori</th><th>Nominal</th><th>Sumber</th><th>Referensi pesan</th><th>Catatan</th></tr></thead><tbody>{data.transactions.map(row=><tr key={row.id}><td>{dateLabel(row.date)}</td><td>{row.unitName}</td><td>{row.type==="income"?"Pemasukan":"Pengeluaran"}</td><td>{row.category}</td><td className={row.type==="income"?"positive-number":"negative-number"}>{money(row.amount)}</td><td>{row.source}</td><td title={row.sourceMessageId ?? undefined}>{row.sourceMessageId ? row.sourceMessageId.slice(0,8) : "—"}</td><td>{row.description||"—"}</td></tr>)}</tbody></table></div>;
}

export default function ReportsPage() {
  const units=useLiveQuery(()=>db.businessUnits.orderBy("name").toArray(),[],[]);
  const [startDate,setStartDate]=useState(firstOfMonth());
  const [endDate,setEndDate]=useState(today());
  const [unitId,setUnitId]=useState("");
  const [tab,setTab]=useState<TabId>("daily");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [restoreCandidate,setRestoreCandidate]=useState<{payload:BackupPayload;filename:string}|null>(null);
  const [restoreBusy,setRestoreBusy]=useState(false);
  const [passwordDialog,setPasswordDialog]=useState<{mode:"encrypt"}|{mode:"decrypt";file:File}|null>(null);
  const [backupPassword,setBackupPassword]=useState("");
  const [passwordBusy,setPasswordBusy]=useState(false);
  const fileRef=useRef<HTMLInputElement>(null);
  const data=useLiveQuery(()=>getReportData({startDate,endDate,unitId:unitId||undefined}),[startDate,endDate,unitId],undefined);
  const periodLabel=`${startDate} s.d. ${endDate}`;
  const currentRows=useMemo(()=>{
    if(!data)return [];
    if(tab==="daily")return data.daily;
    if(tab==="monthly")return data.monthly;
    if(tab==="yearly")return data.yearly;
    if(tab==="units")return data.units;
    if(tab==="categories")return data.categories;
    return [];
  },[data,tab]);

  function applyPreset(preset:string) {
    const now=new Date();
    if(preset==="month"){setStartDate(firstOfMonth());setEndDate(today());}
    if(preset==="last"){setStartDate(lastMonthStart());setEndDate(lastMonthEnd());}
    if(preset==="year"){setStartDate(`${now.getFullYear()}-01-01`);setEndDate(today());}
    if(preset==="all"){
      void db.transactions.toArray().then((rows) => {
        const dates = rows
          .filter((row) => row.status === "confirmed" && !("deletedAt" in row && row.deletedAt))
          .map((row) => row.reportDate)
          .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date))
          .sort();
        setStartDate(dates[0] ?? firstOfMonth());
        setEndDate(today());
      });
    }
  }
  async function exportExcel() {
    if(!data)return;
    setBusy(true);setError("");setNotice("");
    try {
      const blob=createXlsxBlob(data);
      downloadBlob(blob,`REKAPKU-Laporan-${safeFilename(startDate)}-${safeFilename(endDate)}.xlsx`);
      setNotice("File Excel berhasil disiapkan. Workbook berisi ringkasan, harian, bulanan, tahunan, unit, kategori, dan rincian transaksi.");
    } catch(e) {setError(e instanceof Error?e.message:"Gagal membuat file Excel.");}
    finally {setBusy(false);}
  }
  async function exportBackup() {
    setBusy(true);setError("");setNotice("");
    try {
      const payload=await createBackupPayload();
      const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json;charset=utf-8"});
      downloadBlob(blob,`REKAPKU-Backup-${today()}.json`);
      setNotice("Backup JSON berhasil dibuat. Simpan file di lokasi aman.");
    } catch(e) {setError(e instanceof Error?e.message:"Backup gagal dibuat.");}
    finally {setBusy(false);}
  }
  function exportEncryptedBackup() {
    setError("");setNotice("");setBackupPassword("");
    setPasswordDialog({mode:"encrypt"});
  }
  async function readBackup(file?:File) {
    if(!file)return;
    setError("");setNotice("");
    const encryptedFile = file.name.toLowerCase().endsWith(".enc");
    const sizeLimit = encryptedFile ? 70 * 1024 * 1024 : 50 * 1024 * 1024;
    if(file.size>sizeLimit){setError(`Ukuran backup ${encryptedFile ? "terenkripsi" : "JSON"} melebihi batas ${encryptedFile ? "70" : "50"} MB.`);if(fileRef.current)fileRef.current.value="";return;}
    try {
      if(file.name.toLowerCase().endsWith(".enc")) {
        setBackupPassword("");
        setPasswordDialog({mode:"decrypt",file});
        return;
      }
      const payload=await parseBackupText(await file.text());
      setRestoreCandidate({payload,filename:file.name});
    } catch(e) {setError(e instanceof Error?e.message:"File backup tidak dapat dibaca.");}
    finally {if(fileRef.current)fileRef.current.value="";}
  }
  async function processPasswordDialog() {
    if(!passwordDialog)return;
    setPasswordBusy(true);setError("");setNotice("");
    try {
      if(passwordDialog.mode==="encrypt") {
        const payload=await createBackupPayload();
        const encrypted=await encryptBackupPayload(payload,backupPassword);
        downloadBlob(new Blob([encrypted],{type:"application/octet-stream"}),`REKAPKU-Backup-Terenkripsi-${today()}.rekapku.enc`);
        setNotice("Backup terenkripsi AES-256-GCM berhasil dibuat. Simpan kata sandi secara terpisah.");
      } else {
        const payload=await decryptBackupText(await passwordDialog.file.text(),backupPassword);
        setRestoreCandidate({payload,filename:passwordDialog.file.name});
      }
      setPasswordDialog(null);setBackupPassword("");
    } catch(e) {setError(e instanceof Error?e.message:"Proses backup terenkripsi gagal.");}
    finally {setPasswordBusy(false);}
  }
  async function confirmRestore() {
    if(!restoreCandidate)return;
    setRestoreBusy(true);setError("");setNotice("");
    try {
      await restoreBackupPayload(restoreCandidate.payload);
      setRestoreCandidate(null);
      setNotice("Backup berhasil dipulihkan. Data lokal sekarang menggunakan isi file backup.");
    } catch(e) {setError(e instanceof Error?e.message:"Restore gagal. Data lokal tidak diubah.");}
    finally {setRestoreBusy(false);}
  }

  return <>
    <PageHeader title="Laporan Keuangan" description="Rekap terverifikasi per periode, unit usaha, dan kategori. Perhitungan berjalan lokal tanpa koneksi internet." actions={<>
      <button className="button secondary" disabled={!data||busy} onClick={()=>void exportBackup()}><Archive size={15}/> Backup JSON</button>
      <button className="button secondary" disabled={!data||busy} onClick={()=>void exportEncryptedBackup()}><ShieldCheck size={15}/> Backup terenkripsi</button>
      <button className="button secondary" onClick={()=>fileRef.current?.click()}><RefreshCw size={15}/> Restore</button>
      <button className="button primary" disabled={!data||busy} onClick={()=>void exportExcel()}><FileSpreadsheet size={15}/> {busy?"Memproses...":"Export Excel"}</button>
      <input ref={fileRef} type="file" accept=".json,.enc,application/json,application/octet-stream" hidden onChange={e=>void readBackup(e.target.files?.[0])}/>
    </>}/>
    <section className="panel report-filter-panel">
      <div className="report-filter-heading"><div><h2><CalendarDays size={16}/> Parameter laporan</h2><p>Hanya transaksi terkonfirmasi yang tidak diarsipkan dihitung.</p></div><StatusPill tone="green">Data lokal terverifikasi</StatusPill></div>
      <div className="report-filter-controls">
        <label className="field"><span>Tanggal mulai</span><input type="date" value={startDate} max={endDate} onChange={e=>setStartDate(e.target.value)}/></label>
        <label className="field"><span>Tanggal akhir</span><input type="date" value={endDate} min={startDate} onChange={e=>setEndDate(e.target.value)}/></label>
        <label className="field"><span>Unit usaha</span><select value={unitId} onChange={e=>setUnitId(e.target.value)}><option value="">Semua unit</option>{units.map(unit=><option key={unit.id} value={unit.id}>{unit.name}</option>)}</select></label>
        <div className="report-presets"><span>Rentang cepat</span><div><button onClick={()=>applyPreset("month")}>Bulan ini</button><button onClick={()=>applyPreset("last")}>Bulan lalu</button><button onClick={()=>applyPreset("year")}>Tahun ini</button><button onClick={()=>applyPreset("all")}>Semua data</button></div></div>
      </div>
    </section>
    {error?<div className="form-error" role="alert">{error}</div>:null}
    {notice?<div className="form-notice" role="status">{notice}</div>:null}
    {!data?<section className="panel report-loading">Memuat agregasi laporan...</section>:<>
      <div className="report-period-note"><span>Periode aktif: <b>{periodLabel}</b></span><span>{data.totals.count} transaksi terkonfirmasi</span></div>
      <div className="kpi-grid report-kpi-grid">
        <SummaryCard label="Total pemasukan" value={money(data.totals.income)} foot={`${data.totals.activeDays} hari aktif`} icon={<Wallet size={16}/>} kind="blue"/>
        <SummaryCard label="Total pengeluaran" value={money(data.totals.expense)} foot="Transaksi terkonfirmasi" icon={<BarChart3 size={16}/>} kind="amber"/>
        <SummaryCard label="Selisih" value={money(data.totals.net)} foot="Bukan laba bersih" icon={<ShieldCheck size={16}/>} kind="teal"/>
        <SummaryCard label="Rata-rata pemasukan" value={money(Math.round(data.totals.averageIncomePerActiveDay))} foot="Per hari aktif" icon={<CalendarDays size={16}/>} kind="green"/>
      </div>
      <section className="panel report-chart-panel">
        <div className="panel-heading"><div><h2>Tren pemasukan dan pengeluaran</h2><p>Grafik mengikuti rentang tanggal dan filter unit aktif.</p></div><StatusPill tone="blue">{data.daily.length>35?"Agregasi bulanan":"Agregasi harian"}</StatusPill></div>
        <TrendChart data={data}/>
      </section>
      <section className="panel report-data-panel">
        <div className="report-tabs" role="tablist" aria-label="Jenis laporan">{tabs.map(item=><button key={item.id} role="tab" aria-selected={tab===item.id} className={tab===item.id?"active":""} onClick={()=>setTab(item.id)}>{item.label}</button>)}</div>
        <div className="report-table-heading"><div><h2>{tabs.find(item=>item.id===tab)?.label}</h2><p>Nilai dihitung dari transaksi terkonfirmasi dalam periode terpilih.</p></div><span>{tab==="transactions"?data.transactions.length:currentRows.length} baris</span></div>
        {tab==="transactions"?<TransactionTable data={data}/>:<BucketTable rows={currentRows}/>}
      </section>
      <p className="report-disclaimer">Catatan: Selisih adalah pemasukan dikurangi pengeluaran yang tercatat. Angka ini bukan laba bersih karena biaya, kewajiban, dan penyesuaian yang belum dicatat tidak dihitung.</p>
    </>}
    {passwordDialog?<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!passwordBusy){setPasswordDialog(null);setBackupPassword("");}}}><section className="modal-card restore-modal" role="dialog" aria-modal="true" aria-labelledby="backup-password-title">
      <div className="modal-header"><div><span className="eyebrow">ENCRYPTED BACKUP</span><h2 id="backup-password-title">{passwordDialog.mode==="encrypt"?"Buat backup terenkripsi":"Buka backup terenkripsi"}</h2></div><button className="icon-button" disabled={passwordBusy} onClick={()=>{setPasswordDialog(null);setBackupPassword("");}} aria-label="Tutup"><X size={18}/></button></div>
      <p className="muted-copy">{passwordDialog.mode==="encrypt"?"Gunakan kata sandi unik minimal 12 karakter. Simpan terpisah dari file backup.":"Masukkan kata sandi yang digunakan saat backup dibuat. Kata sandi tidak disimpan oleh REKAPKU."}</p>
      {error?<div className="form-error" role="alert">{error}</div>:null}
      <label className="field"><span>Kata sandi backup</span><input type="password" autoComplete={passwordDialog.mode==="encrypt"?"new-password":"current-password"} value={backupPassword} onChange={e=>setBackupPassword(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!passwordBusy)void processPasswordDialog();}} autoFocus/></label>
      {passwordDialog.mode==="encrypt"&&backupPassword.length>0&&backupPassword.length<12?<small className="muted-copy">Minimal 12 karakter.</small>:null}
      <div className="modal-actions"><button className="button secondary" disabled={passwordBusy} onClick={()=>{setPasswordDialog(null);setBackupPassword("");}}>Batal</button><button className="button primary" disabled={passwordBusy||!backupPassword||(passwordDialog.mode==="encrypt"&&backupPassword.length<12)} onClick={()=>void processPasswordDialog()}>{passwordBusy?"Memproses...":passwordDialog.mode==="encrypt"?"Enkripsi dan unduh":"Dekripsi backup"}</button></div>
    </section></div>:null}
    {restoreCandidate?<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!restoreBusy)setRestoreCandidate(null);}}><section className="modal-card restore-modal" role="dialog" aria-modal="true" aria-labelledby="restore-title">
      <div className="modal-header"><div><span className="eyebrow">BACKUP VALIDATION</span><h2 id="restore-title">Konfirmasi pemulihan data</h2></div><button className="icon-button" disabled={restoreBusy} onClick={()=>setRestoreCandidate(null)} aria-label="Tutup"><X size={18}/></button></div>
      <p className="muted-copy">File <b>{restoreCandidate.filename}</b> valid. Restore akan mengganti seluruh data lokal saat ini, bukan menggabungkannya.</p>
      <div className="backup-count-grid">{Object.entries(getBackupCounts(restoreCandidate.payload)).map(([key,count])=><div key={key}><span>{key}</span><b>{count.toLocaleString("id-ID")}</b></div>)}</div>
      <div className="backup-warning"><b>Perhatian privasi dan kehilangan data</b><p>Backup dapat berisi teks chat WhatsApp mentah dan bukti sumber. File JSON biasa tidak terenkripsi. Untuk perlindungan tambahan, gunakan Backup terenkripsi AES-256-GCM. Restore akan menimpa data lokal saat ini; buat backup terbaru sebelum melanjutkan.</p></div>
      <div className="modal-actions"><button className="button secondary" disabled={restoreBusy} onClick={()=>setRestoreCandidate(null)}>Batal</button><button className="button primary" disabled={restoreBusy} onClick={()=>void confirmRestore()}>{restoreBusy?"Memulihkan...":"Ganti data lokal"}</button></div>
    </section></div>:null}
  </>;
}
