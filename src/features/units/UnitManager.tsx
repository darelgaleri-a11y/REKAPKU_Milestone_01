import { useMemo, useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Archive, Check, Edit3, Plus, Search, X } from "lucide-react";
import { db } from "../../lib/db";
import {
  createBusinessUnit,
  setBusinessUnitActive,
  updateBusinessUnit,
  type UnitInput
} from "./unitRepository";
import type { BusinessUnit } from "../../types";
import PageHeader from "../../components/PageHeader";
import StatusPill from "../../components/StatusPill";

const emptyForm = { name: "", category: "", aliasesText: "" };

export default function UnitManager() {
  const units = useLiveQuery(() => db.businessUnits.orderBy("name").toArray(), [], []);
  const [query, setQuery] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<BusinessUnit | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("id-ID");
    if (!needle) return units;
    return units.filter((unit) =>
      [unit.name, unit.category, ...unit.aliases]
        .join(" ")
        .toLocaleLowerCase("id-ID")
        .includes(needle)
    );
  }, [units, query]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setError("");
    setShowForm(true);
  }

  function openEdit(unit: BusinessUnit) {
    setEditing(unit);
    setForm({
      name: unit.name,
      category: unit.category,
      aliasesText: unit.aliases.join(", ")
    });
    setError("");
    setShowForm(true);
  }

  async function saveUnit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const input: UnitInput = {
      name: form.name,
      category: form.category,
      aliases: form.aliasesText.split(/[,\n]/)
    };
    try {
      if (editing) await updateBusinessUnit(editing.id, input);
      else await createBusinessUnit(input);
      setShowForm(false);
      setEditing(null);
      setForm(emptyForm);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan unit.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(unit: BusinessUnit) {
    const next = !unit.isActive;
    const message = next
      ? `Aktifkan kembali ${unit.name}?`
      : `Arsipkan ${unit.name}? Data transaksi historis tidak akan dihapus.`;
    if (!window.confirm(message)) return;
    await setBusinessUnitActive(unit.id, next);
  }

  const activeCount = units.filter((unit) => unit.isActive).length;

  return (
    <>
      <PageHeader
        title="Unit Usaha"
        description="Kelola daftar unit dan nama alias yang nantinya digunakan parser WhatsApp."
        actions={
          <button className="button primary" onClick={openCreate}>
            <Plus size={17} /> Tambah Unit
          </button>
        }
      />

      <div className="summary-strip">
        <div className="summary-box">
          <span>Total unit</span>
          <strong>{units.length}</strong>
        </div>
        <div className="summary-box">
          <span>Unit aktif</span>
          <strong>{activeCount}</strong>
        </div>
        <div className="summary-box">
          <span>Database</span>
          <strong className="summary-state"><span className="live-dot" /> Lokal</strong>
        </div>
      </div>

      <section className="panel">
        <div className="panel-toolbar">
          <div>
            <h2>Daftar unit usaha</h2>
            <p>Perubahan tersimpan langsung di perangkat ini.</p>
          </div>
          <label className="search-box">
            <Search size={16} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari unit atau alias..."
            />
          </label>
        </div>

        {units.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">▣</div>
            <h3>Belum ada unit usaha</h3>
            <p>Tambahkan unit pertama. Daftar ini akan menjadi dasar pencatatan dan pengenalan chat WhatsApp.</p>
            <button className="button primary" onClick={openCreate}>
              <Plus size={17} /> Tambah Unit Pertama
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-state compact">
            <h3>Tidak ada hasil</h3>
            <p>Coba kata kunci lain.</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nama unit</th>
                  <th>Kategori</th>
                  <th>Alias parser</th>
                  <th>Status</th>
                  <th className="align-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((unit) => (
                  <tr key={unit.id}>
                    <td>
                      <div className="unit-cell">
                        <span className="unit-avatar">{unit.name.slice(0, 1).toUpperCase()}</span>
                        <strong>{unit.name}</strong>
                      </div>
                    </td>
                    <td>{unit.category || <span className="muted">Belum diatur</span>}</td>
                    <td>
                      <div className="alias-list">
                        {unit.aliases.length ? unit.aliases.map((alias) => (
                          <span className="alias-chip" key={alias}>{alias}</span>
                        )) : <span className="muted">Belum ada alias</span>}
                      </div>
                    </td>
                    <td>
                      <StatusPill tone={unit.isActive ? "green" : "neutral"}>
                        {unit.isActive ? "Aktif" : "Diarsipkan"}
                      </StatusPill>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button className="icon-button" title="Edit unit" onClick={() => openEdit(unit)}>
                          <Edit3 size={16} />
                        </button>
                        <button
                          className="icon-button"
                          title={unit.isActive ? "Arsipkan unit" : "Aktifkan unit"}
                          onClick={() => void toggleActive(unit)}
                        >
                          {unit.isActive ? <Archive size={16} /> : <Check size={16} />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showForm ? (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShowForm(false);
        }}>
          <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="unit-form-title">
            <div className="modal-header">
              <div>
                <span className="eyebrow">MASTER DATA</span>
                <h2 id="unit-form-title">{editing ? "Edit Unit Usaha" : "Tambah Unit Usaha"}</h2>
              </div>
              <button className="icon-button" onClick={() => setShowForm(false)} aria-label="Tutup">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={(event) => void saveUnit(event)}>
              <label className="field">
                <span>Nama unit <b>*</b></span>
                <input
                  autoFocus
                  required
                  maxLength={80}
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  placeholder="Contoh: OMI Putra"
                />
              </label>
              <label className="field">
                <span>Kategori</span>
                <input
                  maxLength={60}
                  value={form.category}
                  onChange={(event) => setForm({ ...form, category: event.target.value })}
                  placeholder="Contoh: Penjualan, Jasa, Retail"
                />
              </label>
              <label className="field">
                <span>Alias / nama lain</span>
                <textarea
                  rows={3}
                  value={form.aliasesText}
                  onChange={(event) => setForm({ ...form, aliasesText: event.target.value })}
                  placeholder="Pisahkan dengan koma. Contoh: omi p, omi putra"
                />
                <small>Alias membantu sistem mengenali variasi nama unit pada chat.</small>
              </label>
              {error ? <div className="form-error" role="alert">{error}</div> : null}
              <div className="modal-actions">
                <button type="button" className="button secondary" onClick={() => setShowForm(false)}>Batal</button>
                <button type="submit" className="button primary" disabled={saving}>
                  <Check size={16} /> {saving ? "Menyimpan..." : "Simpan Unit"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </>
  );
}
