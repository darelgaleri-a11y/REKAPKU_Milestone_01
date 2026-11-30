import type { BusinessUnit } from "../../types";
import type { ParsedPreview, ReportStatus } from "../../types/import";

export const PARSER_VERSION = "0.2.0";

type ParsedMessage = {
  timestamp: string | null;
  sender: string | null;
  text: string;
  lineStart: number;
  lineEnd: number;
};

function normalize(value: string): string {
  return value.normalize("NFKC").toLocaleLowerCase("id-ID").replace(/\s+/g, " ").trim();
}

function parseDateToken(value: string): string | null {
  const m = value.match(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})\b/);
  if (!m) return null;
  const day = Number(m[1]), month = Number(m[2]);
  let year = Number(m[3]);
  if (year < 100) year += year >= 70 ? 1900 : 2000;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCDate() !== day || d.getUTCMonth() !== month - 1) return null;
  return `${year.toString().padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function splitMessages(raw: string): ParsedMessage[] {
  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  const messages: ParsedMessage[] = [];
  // WhatsApp exports commonly use [dd/mm/yyyy, hh:mm] Name: text or dd/mm/yyyy, hh:mm - Name: text.
  const header = /^(?:\[)?(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}),?\s+(\d{1,2}:\d{2})(?:\])?\s*(?:-\s*|:\s*)(.*?)(?::\s*|$)(.*)$/;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const match = line.match(header);
    if (match) {
      const previous = messages[messages.length - 1];
      if (previous) previous.lineEnd = i;
      const date = parseDateToken(match[1]);
      const sender = match[3]?.trim() || null;
      const body = [match[4] || ""].join("").trim();
      messages.push({
        timestamp: date ? `${date}T${match[2]}:00` : null,
        sender,
        text: body,
        lineStart: i + 1,
        lineEnd: i + 1
      });
    } else if (messages.length && line.trim()) {
      messages[messages.length - 1].text += `\n${line}`;
      messages[messages.length - 1].lineEnd = i + 1;
    } else if (!messages.length && line.trim()) {
      messages.push({ timestamp: null, sender: null, text: line.trim(), lineStart: i + 1, lineEnd: i + 1 });
    }
  }
  return messages.filter((m) => m.text.trim());
}

function amountFromLine(text: string): number | null {
  const cleaned = text.replace(/rp\.?/gi, " ").replace(/\b(rupiah)\b/gi, " ");
  const matches = [...cleaned.matchAll(/(?:^|[^\w])(\d{1,3}(?:[.,]\d{3})+|\d+)(?:,00)?(?=$|[^\w])/g)];
  const values = matches.map((m) => {
    const token = m[1];
    // Indonesian currency notation uses dots or commas as thousands separators.
    const digits = token.replace(/[.,]/g, "");
    const value = Number(digits);
    return Number.isSafeInteger(value) ? value : NaN;
  }).filter((v) => Number.isFinite(v) && v > 0);
  if (!values.length) return null;
  return Math.max(...values);
}

function detectStatus(text: string): ReportStatus | null {
  const value = normalize(text);
  if (/\b(libur|off|cuti)\b/.test(value)) return "holiday";
  if (/\b(tutup|closed)\b/.test(value)) return "closed";
  return null;
}

function detectReportDate(text: string, timestamp: string | null): string | null {
  const explicit = parseDateToken(text);
  return explicit || (timestamp ? timestamp.slice(0, 10) : null);
}

function matchUnit(text: string, units: BusinessUnit[]): { unit: BusinessUnit | null; confidence: number } {
  const haystack = normalize(text);
  const candidates = units
    .filter((u) => u.isActive)
    .flatMap((unit) => [unit.name, ...unit.aliases].map((alias) => ({ unit, alias: normalize(alias) })))
    .filter((entry) => entry.alias.length >= 2 && haystack.includes(entry.alias))
    .sort((a, b) => b.alias.length - a.alias.length);
  if (!candidates.length) return { unit: null, confidence: 0 };
  const best = candidates[0];
  const second = candidates.find((c) => c.unit.id !== best.unit.id);
  if (second && second.alias.length === best.alias.length) return { unit: null, confidence: 0.35 };
  return { unit: best.unit, confidence: best.alias === normalize(best.unit.name) ? 0.95 : 0.88 };
}

function hashText(value: string): string {
  // Stable lightweight fingerprint for local duplicate hints, not a security primitive.
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function parseWhatsAppText(rawText: string, units: BusinessUnit[]): ParsedPreview {
  const normalizedRaw = rawText.replace(/\r\n?/g, "\n").trim();
  if (!normalizedRaw) return { messages: [], items: [], warnings: ["Tempel chat WhatsApp terlebih dahulu."] };

  const parsedMessages = splitMessages(normalizedRaw);
  const messages = parsedMessages.map((m, position) => ({
    ...m,
    position,
    hash: hashText(`${m.timestamp || ""}|${m.sender || ""}|${m.text}`)
  }));


  const items: ParsedPreview["items"] = [];
  const warnings: string[] = [];
  for (const message of messages) {
    const lines = message.text.split("\n").map((line) => line.trim()).filter(Boolean);
    const wholeStatus = detectStatus(message.text);
    const wholeMatch = matchUnit(message.text, units);

    // Common reporting pattern: unit name on the first line, amount on the next line.
    // Treat a multi-line message as one report when exactly one unit is recognized.
    if (wholeMatch.unit) {
      const amountLines = lines.filter((line) => amountFromLine(line) !== null);
      const amountCandidates = amountLines.map((line) => amountFromLine(line)).filter((v): v is number => v !== null);
      const amount = wholeStatus ? null : (amountCandidates.length ? Math.max(...amountCandidates) : null);
      const reportDate = detectReportDate(message.text, message.timestamp);
      const itemWarnings: string[] = [];
      if (!reportDate) itemWarnings.push("Tanggal laporan belum dikenali.");
      if (!wholeStatus && amount === null) itemWarnings.push("Nominal belum ditemukan.");
      if (amountCandidates.length > 1) itemWarnings.push("Beberapa nominal ditemukan dalam satu pesan. Parser memilih nominal terbesar; periksa rincian dan total.");
      const line = amountLines[amountLines.length - 1] || lines[0] || message.text;
      const reportStatus = wholeStatus || (amount !== null ? "reported" : "missing");
      const confidence = Math.max(0.1, Math.min(0.99,
        wholeMatch.confidence + (reportDate ? 0.2 : 0) + (amount !== null || wholeStatus ? 0.2 : 0) - itemWarnings.length * 0.08
      ));
      items.push({
        sourcePosition: message.position,
        reportDate,
        unitId: wholeMatch.unit.id,
        unitName: wholeMatch.unit.name,
        transactionType: /\b(pengeluaran|belanja|biaya)\b/i.test(message.text) ? "expense" : "income",
        amount,
        reportStatus,
        reviewStatus: itemWarnings.length ? "needs_review" : "pending",
        confidence,
        duplicateOf: null,
        conflict: false,
        warnings: itemWarnings,
        evidenceText: message.text,
        description: line
      });
      continue;
    }

    // Fallback for messages that mention multiple units or contain a report per line.
    for (const line of lines) {
      const status = detectStatus(line);
      const { unit, confidence: unitConfidence } = matchUnit(line, units);
      const amount = amountFromLine(line);
      const date = detectReportDate(line, message.timestamp);
      const likelyReport = Boolean(unit || status || amount !== null || /\b(total|pendapatan|omset|pemasukan|setoran)\b/i.test(line));
      if (!likelyReport) continue;

      const itemWarnings: string[] = [];
      if (!unit) itemWarnings.push("Unit belum dikenali. Pilih unit secara manual.");
      if (!date) itemWarnings.push("Tanggal laporan belum dikenali.");
      if (status && amount !== null) itemWarnings.push("Baris berisi status dan nominal; periksa apakah keduanya memang satu laporan.");
      if (!status && amount === null) itemWarnings.push("Nominal belum ditemukan.");
      const confidence = Math.max(0.1, Math.min(0.99,
        (unit ? unitConfidence : 0.2) + (date ? 0.2 : 0) + (amount !== null || status ? 0.2 : 0) - (itemWarnings.length * 0.08)
      ));
      items.push({
        sourcePosition: message.position,
        reportDate: date,
        unitId: unit?.id || null,
        unitName: unit?.name || null,
        transactionType: /\b(pengeluaran|belanja|biaya)\b/i.test(line) ? "expense" : "income",
        amount: status ? null : amount,
        reportStatus: status || (amount !== null ? "reported" : "missing"),
        reviewStatus: itemWarnings.length ? "needs_review" : "pending",
        confidence,
        duplicateOf: null,
        conflict: false,
        warnings: itemWarnings,
        evidenceText: line,
        description: line
      });
    }
  }

  if (!messages.length) warnings.push("Format pesan tidak dikenali. Parser tetap mencoba membaca baris teks biasa.");
  if (!items.length) warnings.push("Tidak ditemukan kandidat laporan. Pastikan chat memuat nama unit, tanggal, status, atau nominal.");
  return { messages, items, warnings };
}
