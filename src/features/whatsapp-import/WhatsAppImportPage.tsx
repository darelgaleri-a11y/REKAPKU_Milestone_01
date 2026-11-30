import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { AlertTriangle, Check, CheckCircle2, FileText, MessageSquareText, Plus, Search, Upload, X } from "lucide-react";
import { db } from "../../lib/db";
import PageHeader from "../../components/PageHeader";
import StatusPill from "../../components/StatusPill";
import type { ImportItem, WhatsAppImport } from "../../types/import";
import { approveImportItem, createWhatsAppImport, getImportItems, getSourceMessage, listImports, rejectImportItem, updateImportItem } from "./importRepository";
import { createBusinessUnit, normalizeUnitText } from "../units/unitRepository";

function money(value: number | null): string {
  return value === null ? "—" : new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
}
function dateLabel(value: string | null): string {
  if (!value) return "Tanggal belum diketahui";
  return new Date(`${value}T00:00:00`).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
}

export default function WhatsAppImportPage() {
  const units = useLiveQuery(() => db.businessUnits.toArray(), [], []);
  const imports = useLiveQuery(() => listImports(), [], []);
  const [rawText, setRawText] = useState("");
  const [sourceName, setSourceName] = useState("Tempel chat WhatsApp");
  const [selectedImport, setSelectedImport] = useState<string | null>(null);
  const [items, setItems] = useState<ImportItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [evidence, setEvidence] = useState<{ title: string; text: string } | null>(null);

  const activeUnits = units.filter((unit) => unit.isActive);
  const filtered = useMemo(() => {
    const needle = query.toLocaleLowerCase("id-ID").trim();
    if (!needle) return items;
    return items.filter((item) => `${item.unitName || ""} ${item.description} ${item.evidenceText}`.toLocaleLowerCase("id-ID").includes(needle));
  }, [items, query]);

  async function loadImport(record: WhatsAppImport) {
    setSelectedImport(record.id);
    setItems(await getImportItems(record.id));
    setNotice("");
    setError("");
  }

  async function handleFile(file?: File) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError("Ukuran TXT maksimal 2 MB.");
      return;
    }
    if (!file.name.toLowerCase().endsWith(".txt")) {
      setError("Format file harus .txt.");
      return;
    }
    setSourceName(file.name);
    setRawText(await file.text());
    setError("");
    setNotice(`File ${file.name} berhasil dibaca. Periksa isi chat sebelum memproses.`);
  }

  async function processImport() {
    if (!rawText.trim()) {
      setError("Tempel chat WhatsApp atau pilih file TXT terlebih dahulu.");
      return;
    }
    if (!activeUnits.length) {
      setError("Tambahkan minimal satu unit usaha aktif sebelum menjalankan parser.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await createWhatsAppImport(rawText, sourceName, units);
      setSelectedImport(result.record.id);
      setItems(result.items);
      setNotice(`${result.items.length} kandidat ditemukan dari ${result.messages.length} pesan. Tidak ada transaksi yang otomatis disetujui.${result.duplicateImport ? " Peringatan: isi impor pernah dimasukkan." : ""} ${result.warnings.join(" ")}`);
      setRawText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memproses chat.");
    } finally {
      setBusy(false);
    }
  }

  async function updateItem(item: ImportItem, patch: Partial<ImportItem>) {
    try {
      await updateImportItem(item.id, patch);
      setItems(await getImportItems(item.importId));
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memperbarui kandidat.");
    }
  }

  async function confirmSuggestedUnit(item: ImportItem) {
    if (!item.unitName?.trim() || item.unitId) return;
    try {
      const normalized = normalizeUnitText(item.unitName);
      const existing = units.find((unit) => unit.normalizedName === normalized);
      if (existing && !existing.isActive) {
        throw new Error("Nama unit sudah ada tetapi sedang diarsipkan. Aktifkan kembali unit tersebut dari Master Unit.");
      }
      const unit = existing || await createBusinessUnit({ name: item.unitName });
      await updateItem(item, { unitId: unit.id, unitName: unit.name, warnings: item.warnings.filter((warning) => !warning.toLowerCase().includes("unit belum terdaftar")) });
      setNotice(`Unit "${unit.name}" berhasil ditautkan ke kandidat ini. Transaksi belum disimpan; tetap perlu persetujuan.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat unit baru.");
    }
  }

  async function approve(item: ImportItem) {
    try {
      await approveImportItem(item.id);
      setItems(await getImportItems(item.importId));
      setNotice("Kandidat disetujui dan disimpan sebagai transaksi terkonfirmasi, dengan bukti sumber tetap terhubung.");
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kandidat tidak dapat disetujui.");
    }
  }

  async function reject(item: ImportItem) {
    await rejectImportItem(item.id);
    setItems(await getImportItems(item.importId));
  }

  async function showEvidence(item: ImportItem) {
    const source = await getSourceMessage(item.sourceMessageId);
    setEvidence({
      title: `Bukti sumber · Pesan #${(source?.position ?? item.sourcePosition) + 1}`,
      text: source?.text || item.evidenceText
    });
  }

  const pendingCount = items.filter((item) => item.reviewStatus !== "approved" && item.reviewStatus !== "rejected").length;
  const approvedCount = items.filter((item) => item.reviewStatus === "approved").length;

  return (
    <>
      <PageHeader title="Import WhatsApp" description="Tempel percakapan atau unggah ekspor TXT. Periksa setiap hasil parser sebelum masuk ke transaksi." />
      <div className="import-layout">
        <section className="panel import-input-panel">
          <div className="panel-heading">
            <div><h2><MessageSquareText size={16} /> Sumber chat</h2><p>Diproses sepenuhnya di perangkat ini.</p></div>
            <StatusPill tone="green">Offline ready</StatusPill>
          </div>
          <div className="import-source-actions">
            <label className="button secondary file-button">
              <Upload size={15} /> Pilih file TXT
              <input type="file" accept=".txt,text/plain" onChange={(e) => void handleFile(e.target.files?.[0])} />
            </label>
            <span className="file-hint">Maksimal 2 MB</span>
            <span className="source-name">{sourceName}</span>
          </div>
          <label className="field">
            <span>Tempel chat WhatsApp</span>
            <textarea className="chat-textarea" value={rawText} onChange={(e) => setRawText(e.target.value)} placeholder={"Contoh:\n[29/11/2026, 08:15] Petugas: OMI Putra\nPendapatan: Rp 1.250.000\n\n[29/11/2026, 08:20] Petugas: OMI Putri - LIBUR"} rows={11} />
          </label>
          <div className="privacy-note"><CheckCircle2 size={15} /><span>Privasi: chat mentah hanya disimpan di IndexedDB perangkat ini. Tidak dikirim ke server atau AI.</span></div>
          {error ? <div className="form-error" role="alert">{error}</div> : null}
          {notice ? <div className="form-notice" role="status">{notice}</div> : null}
          <div className="import-footer">
            <span>{rawText.length.toLocaleString("id-ID")} karakter</span>
            <button className="button primary" disabled={busy} onClick={() => void processImport()}>
              <Plus size={16} /> {busy ? "Memproses..." : "Proses & Preview"}
            </button>
          </div>
        </section>

        <section className="panel import-history-panel">
          <div className="panel-heading"><div><h2>Riwayat impor</h2><p>Sesi impor tersimpan secara lokal.</p></div><StatusPill>{imports.length} sesi</StatusPill></div>
          {imports.length ? (
            <div className="import-history-list">
              {imports.map((record) => (
                <button key={record.id} className={`history-row ${selectedImport === record.id ? "selected" : ""}`} onClick={() => void loadImport(record)}>
                  <span className="history-file"><FileText size={17} /></span>
                  <span className="history-info"><b>{record.sourceName}</b><small>{new Date(record.createdAt).toLocaleString("id-ID")} · {record.itemCount} kandidat</small></span>
                  <StatusPill tone={record.status === "approved" ? "green" : "amber"}>{record.status === "approved" ? "Selesai" : "Review"}</StatusPill>
                </button>
              ))}
            </div>
          ) : (
            <div className="empty-state compact"><div className="empty-icon"><FileText size={20} /></div><h3>Belum ada riwayat</h3><p>Hasil impor akan muncul di sini.</p></div>
          )}
        </section>
      </div>

      {selectedImport ? (
        <section className="panel review-panel">
          <div className="panel-toolbar">
            <div><h2>Preview kandidat transaksi</h2><p>Periksa bukti sumber, tanggal, unit, nominal, dan peringatan sebelum menyetujui.</p></div>
            <div className="review-summary"><StatusPill tone="amber">{pendingCount} perlu ditinjau</StatusPill><StatusPill tone="green">{approvedCount} disetujui</StatusPill></div>
          </div>
          <label className="search-box review-search"><Search size={15}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari unit atau isi pesan..."/></label>
          {filtered.length ? (
            <div className="candidate-list">
              {filtered.map((item) => (
                <article className="candidate-card" key={item.id}>
                  <div className="candidate-top">
                    <div className="candidate-title"><b>{item.unitName || "Unit belum dikenali"}</b><span>{dateLabel(item.reportDate)} · Pesan #{item.sourcePosition + 1}</span></div>
                    <div className="candidate-badges">
                      <StatusPill tone={item.reviewStatus === "approved" ? "green" : item.reviewStatus === "rejected" ? "neutral" : item.conflict || item.duplicateOf ? "red" : "amber"}>
                        {item.reviewStatus === "approved" ? "Disetujui" : item.reviewStatus === "rejected" ? "Ditolak" : "Perlu review"}
                      </StatusPill>
                      <StatusPill tone="blue">{Math.round(item.confidence * 100)}% yakin</StatusPill>
                    </div>
                  </div>
                  {!item.unitId && item.unitName ? (
                    <div className="candidate-warning">
                      <AlertTriangle size={14}/>
                      <span>Rekomendasi unit baru: <b>{item.unitName}</b>. Unit belum dibuat. Konfirmasi terlebih dahulu untuk menambahkannya ke Master Unit.</span>
                      <button className="button secondary" onClick={() => void confirmSuggestedUnit(item)}>Konfirmasi & buat unit</button>
                    </div>
                  ) : null}
                  <div className="candidate-fields">
                    <label className="field"><span>Unit usaha</span><select value={item.unitId || ""} onChange={(e) => {
                      const unit = units.find((u) => u.id === e.target.value);
                      void updateItem(item, { unitId: unit?.id || null, unitName: unit?.name || null });
                    }}><option value="">Pilih unit</option>{units.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}{unit.isActive ? "" : " (arsip)"}</option>)}</select></label>
                    <label className="field"><span>Tanggal laporan</span><input type="date" value={item.reportDate || ""} onChange={(e) => void updateItem(item, { reportDate: e.target.value || null })}/></label>
                    <label className="field"><span>Status laporan</span><select value={item.reportStatus} onChange={(e) => void updateItem(item, { reportStatus: e.target.value as ImportItem["reportStatus"], amount: e.target.value === "reported" ? item.amount : null })}><option value="reported">Ada laporan</option><option value="holiday">LIBUR</option><option value="closed">TUTUP</option><option value="missing">Kosong / belum ada data</option></select></label>
                    <label className="field"><span>Nominal (Rp)</span><input type="number" min="1" step="1" disabled={item.reportStatus !== "reported"} value={item.amount ?? ""} onChange={(e) => void updateItem(item, { amount: e.target.value === "" ? null : Number(e.target.value) })} placeholder="Masukkan nominal"/></label>
                  </div>
                  <div className="candidate-description"><span>{item.description}</span><button className="text-button" onClick={() => void showEvidence(item)}>Lihat bukti sumber</button></div>
                  {item.warnings.length || item.conflict || item.duplicateOf ? (
                    <div className="candidate-warning">
                      <AlertTriangle size={14}/>
                      <span>{[...item.warnings, item.conflict ? "Konflik nominal terdeteksi." : "", item.duplicateOf ? "Kandidat duplikat terdeteksi." : ""].filter(Boolean).join(" ")}</span>
                      {(item.duplicateOf || item.conflict) && item.reviewStatus !== "approved" ? (
                        <button className="text-button" onClick={() => void updateItem(item, { duplicateOf: null, conflict: false, warnings: item.warnings.filter((w) => !w.toLowerCase().includes("duplikat") && !w.toLowerCase().includes("revisi")) })}>Bukan duplikat / konflik</button>
                      ) : null}
                    </div>
                  ) : null}
                  <div className="candidate-actions">
                    <span className="candidate-type">{item.transactionType === "income" ? "Pemasukan" : "Pengeluaran"}</span>
                    <strong>{item.reportStatus === "reported" ? money(item.amount) : item.reportStatus === "holiday" ? "LIBUR" : item.reportStatus === "closed" ? "TUTUP" : "KOSONG"}</strong>
                    <div className="candidate-buttons">
                      {item.reviewStatus !== "approved" && item.reviewStatus !== "rejected" ? <>
                        <button className="button secondary danger-button" onClick={() => void reject(item)}><X size={14}/> Tolak</button>
                        <button className="button primary" disabled={!item.unitId || !item.reportDate || Boolean(item.duplicateOf) || item.conflict || (item.reportStatus === "reported" && (!item.amount || item.amount <= 0)) || item.reportStatus === "missing"} onClick={() => void approve(item)}><Check size={14}/> Setujui</button>
                      </> : <StatusPill tone={item.reviewStatus === "approved" ? "green" : "neutral"}>{item.reviewStatus === "approved" ? "Tersimpan" : "Ditolak"}</StatusPill>}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : <div className="empty-state compact"><h3>Tidak ada kandidat</h3><p>Belum ada baris yang cocok dengan pencarian.</p></div>}
        </section>
      ) : null}

      {evidence ? (
        <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setEvidence(null); }}>
          <section className="modal-card evidence-modal" role="dialog" aria-modal="true">
            <div className="modal-header"><div><span className="eyebrow">SOURCE EVIDENCE</span><h2>{evidence.title}</h2></div><button className="icon-button" onClick={() => setEvidence(null)}><X size={18}/></button></div>
            <pre>{evidence.text}</pre>
            <div className="modal-actions"><button className="button primary" onClick={() => setEvidence(null)}>Tutup</button></div>
          </section>
        </div>
      ) : null}
    </>
  );
}
