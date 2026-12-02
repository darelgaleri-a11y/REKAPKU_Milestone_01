import fs from "node:fs";
import path from "node:path";

const target = path.resolve("src/lib/supabaseCloud.ts");
if (!fs.existsSync(path.resolve("package.json"))) {
  throw new Error("package.json tidak ditemukan. Jalankan script dari folder utama proyek REKAPKU.");
}
if (!fs.existsSync(target)) {
  throw new Error("src/lib/supabaseCloud.ts tidak ditemukan. Pastikan folder proyek yang dibuka benar.");
}

let source = fs.readFileSync(target, "utf8");
const oldImportWithIgnore = `// @ts-ignore -- Supabase dependency is intentionally provided by the application's package setup.
import { createClient } from "@supabase/supabase-js";`;
const oldImport = 'import { createClient } from "@supabase/supabase-js";';
const newImport =
  'import { createClient } from "@supabase/supabase-js";\n' +
  'import type { Database } from "./database.types";';

if (source.includes(oldImportWithIgnore)) {
  source = source.replace(oldImportWithIgnore, newImport);
} else if (source.includes(oldImport)) {
  source = source.replace(oldImport, newImport);
} else if (!source.includes('import type { Database } from "./database.types";')) {
  throw new Error("Baris import createClient tidak ditemukan. Tidak ada file yang diubah.");
}

const oldType = "type SupabaseClient = ReturnType<typeof createClient>;";
const newType = "type SupabaseClient = ReturnType<typeof createClient<Database>>;";
if (source.includes(oldType)) {
  source = source.replace(oldType, newType);
} else if (!source.includes(newType)) {
  throw new Error("Alias tipe SupabaseClient tidak ditemukan. Tidak ada file yang ditulis.");
}

const oldClient = "client = createClient(url, anonKey, {";
const newClient = "client = createClient<Database>(url, anonKey, {";
if (source.includes(oldClient)) {
  source = source.replace(oldClient, newClient);
} else if (!source.includes(newClient)) {
  throw new Error("Pemanggilan createClient yang diharapkan tidak ditemukan. Tidak ada file yang ditulis.");
}

fs.writeFileSync(target, source, "utf8");
console.log("Berhasil menghubungkan Supabase client ke tipe database REKAPKU.");
console.log("Pastikan src/lib/database.types.ts sudah disalin dari paket ini.");
console.log("File diperbarui: src/lib/supabaseCloud.ts");
