import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Activity, ClipboardList, Edit3, Lock, Plus, Search, Trash2, Unlock, X } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import StatusPill from "../../components/StatusPill";
import { db } from "../../lib/db";
import type { BusinessUnit } from "../../types";
import type { FinancialTransaction, PeriodLock, TransactionInput } from "../../types/transactions";
import {
  createManualTransaction, getTransactionAudit, listPeriodLocks, listTransactions,
  lockPeriod, restoreTransaction, softDeleteTransaction, unlockPeriod, updateTransaction, voidTransaction
} from "./transactionRepository";

const money = (v: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(v);
const today = () => new Date().toISOString().slice(0, 10);
const blank: TransactionInput = { businessUnitId: "", reportDate: today(), transactionType: "income", amount: 0, category: "", paymentMethod: "", description: "" };

export default function TransactionsPage() {
  // Explicit result types keep the page strongly typed and make errors easier to diagnose.
  const unitsResult = useLiveQuery(
    (): Promise<BusinessUnit[]> => db.businessUnits.toArray(),
    []
  );
  const units: BusinessUnit[] = (unitsResult ?? []) as BusinessUnit[];
  const [refresh, setRefresh] = useState(0);
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [unitFilter, setUnitFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<FinancialTransaction | null>(null);
  const [form, setForm] = useState<TransactionInput>(blank);
  const [reason, setReason] = useState("");
  const [modalReason, setModalReason] = useState("");
  const [actionTarget, setActionTarget] = useState<{ tx: FinancialTransaction; action: "delete" | "void" | "restore" } | null>(null);
  const [audit, setAudit] = useState<{ tx: FinancialTransaction; logs: Awaited<ReturnType<typeof getTransactionAudit>> } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [lockStart, setLockStart] = useState(new Date().toISOString().slice(0, 7) + "-01");
  const [lockEnd, setLockEnd] = useState(new Date().toISOString().slice(0, 7) + "-" + String(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate()).padStart(2, "0"));
  const [lockReason, setLockReason] = useState("");
  const [locksOpen, setLocksOpen] = useState(false);

  const txsResult = useLiveQuery(
    (): Promise<FinancialTransaction[]> => listTransactions({
      from: from || undefined,
      to: to || undefined,
      unitId: unitFilter || undefined,
      type: typeFilter || undefined,
      status: statusFilter || undefined,
      includeDeleted
    }),
    [from, to, unitFilter, typeFilter, statusFilter, includeDeleted, refresh]
  );
  const txs: FinancialTransaction[] = (txsResult ?? []) as FinancialTransaction[];

  const locksResult = useLiveQuery(
    (): Promise<PeriodLock[]> => listPeriodLocks(),
    [refresh]
  );
  const locks: PeriodLock[] = (locksResult ?? []) as PeriodLock[];

  const filtered = useMemo(() => {
    const q = search.toLocaleLowerCase("id-ID").trim();
    if (!q) return txs;
    return txs.filter((t: FinancialTransaction) =>
      `${t.description} ${t.category} ${units.find((u: BusinessUnit) => u.id === t.businessUnitId)?.name || ""}`
        .toLocaleLowerCase("id-ID").includes(q)
    );
  }, [txs, search, units]);

  const totalIncome = filtered
    .filter((t: FinancialTransaction) => t.status === "confirmed" && t.transactionType === "income")
    .reduce((sum: number, t: FinancialTransaction) => sum + t.amount, 0);
  const totalExpense = filtered
    .filter((t: FinancialTransaction) => t.status === "confirmed" && t.transactionType === "expense")
    .reduce((sum: number, t: FinancialTransaction) => sum + t.amount, 0);

  function startCreate() {
    setEditing(null); setForm(blank); setReason(""); setFormOpen(true); setError("");
  }
  function startEdit(tx: FinancialTransaction) {
    setEditing(tx);
    setForm({
      businessUnitId: tx.businessUnitId, reportDate: tx.reportDate,
      transactionType: tx.transactionType, amount: tx.amount,
      category: tx.category, paymentMethod: tx.paymentMethod, description: tx.description
    });
    setReason(""); setFormOpen(true); setError("");
  }
  async function save() {
    try {
      if (editing) await updateTransaction(editing.id, form, reason);
      else await createManualTransaction(form);
      setFormOpen(false);
      setNotice(editing ? "Koreksi tersimpan dan masuk audit trail." : "Transaksi manual berhasil disimpan.");
      setError(""); setRefresh(v => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan transaksi.");
    }
  }
  async function runAction() {
    if (!actionTarget) return;
    try {
      if (actionTarget.action === "delete") await softDeleteTransaction(actionTarget.tx.id, modalReason);
      if (actionTarget.action === "void") await voidTransaction(actionTarget.tx.id, modalReason);
      if (actionTarget.action === "restore") await restoreTransaction(actionTarget.tx.id, modalReason);
      setActionTarget(null); setModalReason("");
      setNotice("Perubahan status berhasil dicatat pada audit trail.");
      setError(""); setRefresh(v => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Aksi gagal.");
    }
  }
  async function showAudit(tx: FinancialTransaction) {
    setAudit({ tx, logs: await getTransactionAudit(tx.id) });
  }
  async function doLock() {
    try {
      await lockPeriod(lockStart, lockEnd, lockReason);
      setLockReason(""); setNotice("Periode berhasil dikunci."); setError(""); setRefresh(v => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengunci periode.");
    }
  }
  async function doUnlock(lock: PeriodLock) {
    const reason = window.prompt("Alasan membuka kunci periode:");
    if (reason === null) return;
    try {
      await unlockPeriod(lock.id, reason);
      setNotice("Periode dibuka dan perubahan dicatat."); setRefresh(v => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal membuka periode.");
    }
  }

  return <>
    <PageHeader title="Transaksi" description="Buku transaksi pemasukan dan pengeluaran, koreksi, bukti sumber, dan audit trail." actions={<button className="button primary" onClick={startCreate}><Plus size={15}/> Tambah transaksi</button>}/>
    <div className="transaction-kpis">
      <div className="kpi-card"><span>Total pemasukan terkonfirmasi</span><b>{money(totalIncome)}</b></div>
      <div className="kpi-card"><span>Total pengeluaran terkonfirmasi</span><b>{money(totalExpense)}</b></div>
      <div className="kpi-card"><span>Selisih pemasukan-pengeluaran</span><b>{money(totalIncome-totalExpense)}</b></div>
      <div className="kpi-card"><span>Periode terkunci</span><b>{locks.length}</b></div>
    </div>
    {error ? <div className="form-error" role="alert">{error}</div> : null}
    {notice ? <div className="form-notice" role="status">{notice}</div> : null}
    <section className="panel transaction-panel">
      <div className="panel-toolbar">
        <div><h2><Activity size={16}/> Buku transaksi</h2><p>Draft dan void tidak masuk ringkasan. Data terhapus hanya tampil jika opsi arsip aktif.</p></div>
        <button className="button secondary" onClick={() => setLocksOpen(v => !v)}><Lock size={14}/> Kelola periode</button>
      </div>
      <div className="transaction-filters">
        <label className="search-box"><Search size={15}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Cari catatan, kategori, unit..."/></label>
        <input aria-label="Dari tanggal" type="date" value={from} onChange={e => setFrom(e.target.value)}/>
        <input aria-label="Sampai tanggal" type="date" value={to} onChange={e => setTo(e.target.value)}/>
        <select value={unitFilter} onChange={e => setUnitFilter(e.target.value)}><option value="">Semua unit</option>{units.map((u: BusinessUnit) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
        <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}><option value="">Semua jenis</option><option value="income">Pemasukan</option><option value="expense">Pengeluaran</option></select>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}><option value="">Semua status</option><option value="confirmed">Terkonfirmasi</option><option value="draft">Draft</option><option value="void">Void</option></select>
        <label className="archive-toggle"><input type="checkbox" checked={includeDeleted} onChange={e => setIncludeDeleted(e.target.checked)}/> Tampilkan arsip</label>
      </div>
      {filtered.length ? <div className="transaction-table-wrap"><table className="transaction-table"><thead><tr><th>Tanggal</th><th>Unit</th><th>Jenis</th><th>Nominal</th><th>Sumber</th><th>Status</th><th>Aksi</th></tr></thead><tbody>
        {filtered.map((tx: FinancialTransaction) => <tr key={tx.id}>
          <td>{new Date(tx.reportDate + "T00:00:00").toLocaleDateString("id-ID")}</td>
          <td><b>{units.find((u: BusinessUnit) => u.id === tx.businessUnitId)?.name || "Unit dihapus"}</b><small>{tx.category || "Tanpa kategori"}</small></td>
          <td><span className={tx.transactionType === "income" ? "type-income" : "type-expense"}>{tx.transactionType === "income" ? "Pemasukan" : "Pengeluaran"}</span></td>
          <td className="amount-cell">{money(tx.amount)}</td>
          <td>{tx.source === "manual" ? "Manual" : "WhatsApp"}</td>
          <td><StatusPill tone={tx.deletedAt || tx.status === "void" ? "red" : tx.status === "confirmed" ? "green" : "amber"}>{tx.deletedAt ? "Diarsipkan" : tx.status === "confirmed" ? "Terkonfirmasi" : tx.status === "void" ? "Void" : "Draft"}</StatusPill></td>
          <td><div className="row-actions">
            {!tx.deletedAt && tx.status !== "void" ? <>
              <button title="Edit" onClick={() => startEdit(tx)}><Edit3 size={14}/></button>
              <button title="Void" onClick={() => { setActionTarget({ tx, action: "void" }); setModalReason(""); }}><X size={14}/></button>
              <button title="Arsipkan" onClick={() => { setActionTarget({ tx, action: "delete" }); setModalReason(""); }}><Trash2 size={14}/></button>
            </> : null}
            {tx.deletedAt ? <button title="Pulihkan" onClick={() => { setActionTarget({ tx, action: "restore" }); setModalReason(""); }}><Unlock size={14}/></button> : null}
            <button title="Riwayat audit" onClick={() => void showAudit(tx)}><ClipboardList size={14}/></button>
          </div></td>
        </tr>)}
      </tbody></table></div> : <div className="empty-state compact"><div className="empty-icon"><Activity size={20}/></div><h3>Belum ada transaksi</h3><p>Catat transaksi manual atau setujui kandidat dari Import WhatsApp.</p><button className="button primary" onClick={startCreate}>Tambah transaksi</button></div>}
    </section>

    {locksOpen ? <section className="panel period-lock-panel">
      <div className="panel-heading"><div><h2>Penguncian periode</h2><p>Transaksi dalam rentang terkunci tidak dapat ditambah, diedit, dihapus, atau di-void.</p></div></div>
      <div className="lock-form">
        <label className="field"><span>Dari</span><input type="date" value={lockStart} onChange={e => setLockStart(e.target.value)}/></label>
        <label className="field"><span>Sampai</span><input type="date" value={lockEnd} onChange={e => setLockEnd(e.target.value)}/></label>
        <label className="field"><span>Alasan</span><input value={lockReason} onChange={e => setLockReason(e.target.value)} placeholder="Contoh: Tutup buku November"/></label>
        <button className="button primary" onClick={() => void doLock()}><Lock size={14}/> Kunci periode</button>
      </div>
      {locks.length ? <div className="lock-list">{locks.map((lock: PeriodLock) => <div key={lock.id}>
        <span><b>{lock.periodStart} – {lock.periodEnd}</b><small>{lock.reason} · {new Date(lock.lockedAt).toLocaleString("id-ID")}</small></span>
        <button className="button secondary" onClick={() => void doUnlock(lock)}><Unlock size={14}/> Buka kunci</button>
      </div>)}</div> : <p className="muted-copy">Belum ada periode terkunci.</p>}
    </section> : null}

    {formOpen ? <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setFormOpen(false); }}>
      <section className="modal-card transaction-modal" role="dialog" aria-modal="true">
        <div className="modal-header"><div><span className="eyebrow">{editing ? "CORRECTION WORKFLOW" : "MANUAL ENTRY"}</span><h2>{editing ? "Koreksi transaksi" : "Tambah transaksi"}</h2></div><button className="icon-button" onClick={() => setFormOpen(false)}><X size={18}/></button></div>
        <div className="transaction-form-grid">
          <label className="field"><span>Tanggal</span><input type="date" value={form.reportDate} onChange={e => setForm({...form, reportDate: e.target.value})}/></label>
          <label className="field"><span>Unit usaha</span><select value={form.businessUnitId} onChange={e => setForm({...form, businessUnitId: e.target.value})}><option value="">Pilih unit</option>{units.filter((u: BusinessUnit) => u.isActive).map((u: BusinessUnit) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
          <label className="field"><span>Jenis transaksi</span><select value={form.transactionType} onChange={e => setForm({...form, transactionType: e.target.value as TransactionInput["transactionType"]})}><option value="income">Pemasukan</option><option value="expense">Pengeluaran</option></select></label>
          <label className="field"><span>Nominal (Rp)</span><input type="number" min="1" step="1" value={form.amount || ""} onChange={e => setForm({...form, amount: Number(e.target.value)})}/></label>
          <label className="field"><span>Kategori</span><input value={form.category} onChange={e => setForm({...form, category: e.target.value})} placeholder="Penjualan, operasional..."/></label>
          <label className="field"><span>Metode pembayaran</span><select value={form.paymentMethod} onChange={e => setForm({...form, paymentMethod: e.target.value})}><option value="">Tidak ditentukan</option><option>Tunai</option><option>Transfer</option><option>QRIS</option><option>Lainnya</option></select></label>
          <label className="field full"><span>Catatan</span><textarea rows={2} value={form.description} onChange={e => setForm({...form, description: e.target.value})}/></label>
          {editing ? <label className="field full"><span>Alasan koreksi (wajib)</span><textarea rows={2} value={reason} onChange={e => setReason(e.target.value)} placeholder="Jelaskan alasan perubahan nominal/tanggal/unit..."/></label> : null}
        </div>
        <div className="modal-actions"><button className="button secondary" onClick={() => setFormOpen(false)}>Batal</button><button className="button primary" onClick={() => void save()}>{editing ? "Simpan koreksi" : "Simpan transaksi"}</button></div>
      </section>
    </div> : null}

    {actionTarget ? <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setActionTarget(null); }}>
      <section className="modal-card" role="dialog" aria-modal="true">
        <div className="modal-header"><div><span className="eyebrow">STATUS CHANGE</span><h2>{actionTarget.action === "delete" ? "Arsipkan transaksi" : actionTarget.action === "void" ? "Void transaksi" : "Pulihkan transaksi"}</h2></div><button className="icon-button" onClick={() => setActionTarget(null)}><X size={18}/></button></div>
        <p className="muted-copy">Tindakan ini akan dicatat pada audit trail. Alasan wajib diisi.</p>
        <label className="field"><span>Alasan</span><textarea rows={3} value={modalReason} onChange={e => setModalReason(e.target.value)}/></label>
        <div className="modal-actions"><button className="button secondary" onClick={() => setActionTarget(null)}>Batal</button><button className="button primary" onClick={() => void runAction()}>Konfirmasi</button></div>
      </section>
    </div> : null}

    {audit ? <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setAudit(null); }}>
      <section className="modal-card audit-modal" role="dialog" aria-modal="true">
        <div className="modal-header"><div><span className="eyebrow">AUDIT TRAIL</span><h2>Riwayat perubahan</h2></div><button className="icon-button" onClick={() => setAudit(null)}><X size={18}/></button></div>
        {audit.logs.length ? <div className="audit-list">{audit.logs.map(log => <article key={log.id}>
          <div><StatusPill tone="blue">{log.action}</StatusPill><small>{new Date(log.createdAt).toLocaleString("id-ID")} · {log.actor}</small></div>
          <p>{log.reason}</p><details><summary>Lihat nilai sebelum/sesudah</summary><pre>{JSON.stringify({ before: log.beforeData, after: log.afterData }, null, 2)}</pre></details>
        </article>)}</div> : <p>Belum ada riwayat.</p>}
        <div className="modal-actions"><button className="button primary" onClick={() => setAudit(null)}>Tutup</button></div>
      </section>
    </div> : null}
  </>;
}
