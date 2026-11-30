import { readFile, writeFile, copyFile } from "node:fs/promises";

const changes = [
  {
    path: "src/features/reports/ReportsPage.tsx",
    replacements: [
      [
        'import { Archive, BarChart3, CalendarDays, Download, FileSpreadsheet, RefreshCw, ShieldCheck, Table2, Wallet, X } from "lucide-react";',
        'import { Archive, BarChart3, CalendarDays, FileSpreadsheet, RefreshCw, ShieldCheck, Table2, Wallet, X } from "lucide-react";'
      ]
    ]
  },
  {
    path: "src/features/whatsapp-import/WhatsAppImportPage.tsx",
    replacements: [
      [
        'import { AlertTriangle, Check, CheckCircle2, ChevronDown, FileText, MessageSquareText, Plus, Search, Upload, X } from "lucide-react";',
        'import { AlertTriangle, Check, CheckCircle2, FileText, MessageSquareText, Plus, Search, Upload, X } from "lucide-react";'
      ]
    ]
  },
  {
    path: "src/features/reports/backupService.ts",
    replacements: [
      [
`  const data = await db.transaction("r",
    db.businessUnits, db.appSettings, db.whatsappImports, db.sourceMessages,
    db.importItems, db.transactions, db.auditLogs, db.periodLocks, db.analysisRuns, db.analysisInsights,
    async () => {`,
`  const data: Record<TableName, unknown[]> = await db.transaction(
    "r",
    [
      db.businessUnits, db.appSettings, db.whatsappImports, db.sourceMessages,
      db.importItems, db.transactions, db.auditLogs, db.periodLocks,
      db.analysisRuns, db.analysisInsights
    ],
    async (): Promise<Record<TableName, unknown[]>> => {`
      ],
      [
`  if (!isObject(parsed.data)) throw new Error("Bagian data backup tidak ditemukan.");
  const data = {} as Record<TableName, unknown[]>;
  const sourceTables = parsed.schemaVersion === 3 ? LEGACY_TABLES : TABLES;
  for (const name of sourceTables) {
    const rows = parsed.data[name];`,
`  const backupData = parsed.data;
  if (!isObject(backupData)) throw new Error("Bagian data backup tidak ditemukan.");
  const data = {} as Record<TableName, unknown[]>;
  const sourceTables = parsed.schemaVersion === 3 ? LEGACY_TABLES : TABLES;
  for (const name of sourceTables) {
    const rows = backupData[name];`
      ],
      [
`  await db.transaction("rw",
    db.businessUnits, db.appSettings, db.whatsappImports, db.sourceMessages,
    db.importItems, db.transactions, db.auditLogs, db.periodLocks, db.analysisRuns, db.analysisInsights,
    db.syncOutbox, db.syncConflicts,
    async () => {`,
`  await db.transaction(
    "rw",
    [
      db.businessUnits, db.appSettings, db.whatsappImports, db.sourceMessages,
      db.importItems, db.transactions, db.auditLogs, db.periodLocks,
      db.analysisRuns, db.analysisInsights, db.syncOutbox, db.syncConflicts
    ],
    async () => {`
      ],
      [
        'if (rows.length) await db.table(name).bulkAdd(rows);',
        'if (rows.length) await db.table(name).bulkAdd(rows as never[]);'
      ],
      [
`async function deriveBackupKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  if (!globalThis.crypto?.subtle) throw new Error("Browser tidak mendukung enkripsi backup.");
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);`,
`function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return Uint8Array.from(bytes).buffer as ArrayBuffer;
}

async function deriveBackupKey(password: string, salt: ArrayBuffer): Promise<CryptoKey> {
  if (!globalThis.crypto?.subtle) throw new Error("Browser tidak mendukung enkripsi backup.");
  const material = await crypto.subtle.importKey("raw", toArrayBuffer(new TextEncoder().encode(password)), "PBKDF2", false, ["deriveKey"]);`
      ],
      [
        'const key = await deriveBackupKey(password, salt);',
        'const key = await deriveBackupKey(password, toArrayBuffer(salt));'
      ],
      [
        'const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext);',
`const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(plaintext)
  );`
      ],
      [
        'const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);',
`const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: toArrayBuffer(iv) },
      key,
      toArrayBuffer(ciphertext)
    );`
      ]
    ]
  }
];

const staged = [];
for (const item of changes) {
  let content = await readFile(item.path, "utf8");
  let changed = false;

  for (const [before, after] of item.replacements) {
    const count = content.split(before).length - 1;
    if (count !== 1) {
      throw new Error(
        `${item.path}: expected one exact match, found ${count}. ` +
        `No files have been changed. Check that the repository matches the inspected revision.`
      );
    }
    content = content.replace(before, after);
    changed = true;
  }

  if (changed) staged.push({ path: item.path, content });
}

// Preflight all files before writing any of them.
for (const item of staged) {
  await copyFile(item.path, `${item.path}.before-vercel-build-fix.bak`);
}
for (const item of staged) {
  await writeFile(item.path, item.content, "utf8");
}

console.log(`Updated ${staged.length} files. Original copies saved as .bak files.`);
console.log("Next: npm test && npm run build");
