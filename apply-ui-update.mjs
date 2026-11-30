import { readFile, writeFile, copyFile } from "node:fs/promises";

const path = "src/features/whatsapp-import/WhatsAppImportPage.tsx";
let source = await readFile(path, "utf8");
const replacements = [
  [
    'import { approveImportItem, createWhatsAppImport, getImportItems, getSourceMessage, listImports, rejectImportItem, updateImportItem } from "./importRepository";',
    'import { approveImportItem, createWhatsAppImport, getImportItems, getSourceMessage, listImports, rejectImportItem, updateImportItem } from "./importRepository";\nimport { createBusinessUnit, normalizeUnitText } from "../units/unitRepository";'
  ],
  [
    '  async function approve(item: ImportItem) {',
    `  async function confirmSuggestedUnit(item: ImportItem) {
    if (!item.unitName?.trim() || item.unitId) return;
    try {
      const normalized = normalizeUnitText(item.unitName);
      const existing = units.find((unit) => unit.normalizedName === normalized);
      if (existing && !existing.isActive) {
        throw new Error("Nama unit sudah ada tetapi sedang diarsipkan. Aktifkan kembali unit tersebut dari Master Unit.");
      }
      const unit = existing || await createBusinessUnit({ name: item.unitName });
      await updateItem(item, { unitId: unit.id, unitName: unit.name, warnings: item.warnings.filter((warning) => !warning.toLowerCase().includes("unit belum terdaftar")) });
      setNotice(\`Unit "\${unit.name}" berhasil ditautkan ke kandidat ini. Transaksi belum disimpan; tetap perlu persetujuan.\`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat unit baru.");
    }
  }

  async function approve(item: ImportItem) {`
  ],
  [
    '                  <div className="candidate-fields">',
    `                  {!item.unitId && item.unitName ? (
                    <div className="candidate-warning">
                      <AlertTriangle size={14}/>
                      <span>Rekomendasi unit baru: <b>{item.unitName}</b>. Unit belum dibuat. Konfirmasi terlebih dahulu untuk menambahkannya ke Master Unit.</span>
                      <button className="button secondary" onClick={() => void confirmSuggestedUnit(item)}>Konfirmasi & buat unit</button>
                    </div>
                  ) : null}
                  <div className="candidate-fields">`
  ]
];

for (const [before, after] of replacements) {
  const count = source.split(before).length - 1;
  if (count !== 1) {
    throw new Error(`Tidak dapat memperbarui ${path}: potongan target ditemukan ${count} kali. File tidak diubah.`);
  }
  source = source.replace(before, after);
}

await copyFile(path, `${path}.before-wa-report-update.bak`);
await writeFile(path, source, "utf8");
console.log("WhatsAppImportPage.tsx diperbarui. Salinan .bak telah dibuat.");
console.log("Lanjutkan dengan npm test dan npm run build.");
