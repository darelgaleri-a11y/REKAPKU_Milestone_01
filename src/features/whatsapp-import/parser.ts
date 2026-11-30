import type { BusinessUnit } from "../../types";
import type { ParsedPreview, ReportStatus } from "../../types/import";

export const PARSER_VERSION = "0.4.0";

type ParsedMessage = {
  timestamp: string | null;
  sender: string | null;
  text: string;
  lineStart: number;
  lineEnd: number;
};

const MONTHS: Record<string, number> = {
  januari: 1, februari: 2, maret: 3, april: 4, mei: 5,
  juni: 6, juli: 7, agustus: 8, september: 9, oktober: 10,
  november: 11, desember: 12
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

function parseIndonesianDate(value: string): string | null {
  const match = normalize(value).match(/\b(\d{1,2})\s+(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)\s+(\d{4})\b/);
  if (!match) return null;
  const day = Number(match[1]), month = MONTHS[match[2]], year = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCDate() !== day || date.getUTCMonth() !== month - 1) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function detectReportDate(text: string, timestamp: string | null): string | null {
  return parseDateToken(text) || parseIndonesianDate(text) || (timestamp ? timestamp.slice(0, 10) : null);
}

function splitMessages(raw: string): ParsedMessage[] {
  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  const messages: ParsedMessage[] = [];
  const header = /^(?:\[)?(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}),?\s+(\d{1,2}:\d{2})(?:\])?\s*(?:-\s*|:\s*)(.*?)(?::\s*|$)(.*)$/;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const match = line.match(header);
    if (match) {
      const previous = messages[messages.length - 1];
      if (previous) previous.lineEnd = i;
      const date = parseDateToken(match[1]);
      messages.push({
        timestamp: date ? `${date}T${match[2]}:00` : null,
        sender: match[3]?.trim() || null,
        text: (match[4] || "").trim(),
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

type AmountResult = { amount: number; warning?: string };

function parseAmountToken(value: string): AmountResult | null {
  const token = value.replace(/rp\.?/gi, "").replace(/\b(rupiah)\b/gi, "").replace(/\s/g, "").trim();
  if (!token) return null;

  // Common typo in manually typed Indonesian reports: 320.00 is treated as 320.000.
  // This is flagged for mandatory human review rather than silently trusted.
  if (/^\d{1,3}[.,]00$/.test(token)) {
    const amount = Number(token.slice(0, -3)) * 1000;
    return Number.isSafeInteger(amount) && amount > 0
      ? { amount, warning: `Format nominal "${value}" tidak baku; dibaca sebagai Rp${amount.toLocaleString("id-ID")}. Periksa sebelum menyetujui.` }
      : null;
  }

  if (/^\d{1,3}(?:[.,]\d{3})+$/.test(token)) {
    const amount = Number(token.replace(/[.,]/g, ""));
    return Number.isSafeInteger(amount) && amount > 0 ? { amount } : null;
  }
  if (/^\d+$/.test(token)) {
    const amount = Number(token);
    return Number.isSafeInteger(amount) && amount > 0 ? { amount } : null;
  }
  return null;
}

function amountFromLine(text: string): AmountResult | null {
  const matches = [...text.matchAll(/(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{1,3}[.,]00|\d+)(?=$|[^\d])/gi)];
  const values = matches
    .map((match) => parseAmountToken(match[1]))
    .filter((value): value is AmountResult => value !== null);
  if (!values.length) return null;
  return values[values.length - 1];
}

function detectStatus(text: string): ReportStatus | null {
  const value = normalize(text);
  if (/\b(libur|off|cuti)\b/.test(value)) return "holiday";
  if (/\b(tutup|closed)\b/.test(value)) return "closed";
  return null;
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

function matchExactUnit(name: string, units: BusinessUnit[]): { unit: BusinessUnit | null; confidence: number } {
  const key = normalize(name);
  const candidates = units.filter((unit) => unit.isActive && [unit.name, ...unit.aliases].some((alias) => normalize(alias) === key));
  if (candidates.length !== 1) return { unit: null, confidence: 0 };
  const unit = candidates[0];
  return { unit, confidence: normalize(unit.name) === key ? 0.99 : 0.92 };
}

function hashText(value: string): string {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

type ReportSection = { name: string; headingValue: string; lines: string[] };

function parseMoneyReport(
  rawText: string,
  messages: ParsedPreview["messages"],
  units: BusinessUnit[]
): ParsedPreview | null {
  if (!/\blist\s+uang\s+masuk\b/i.test(rawText)) return null;

  const lines = rawText.replace(/\r\n?/g, "\n").split("\n");
  const reportDate = detectReportDate(rawText, null);
  const sections: ReportSection[] = [];
  let current: ReportSection | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^list\s+uang\s+masuk\b/i.test(line) || parseIndonesianDate(line)) continue;

    const heading = line.match(/^\s*\d+\s*[.)]\s*(.+?)\s*$/);
    if (heading) {
      const raw = heading[1].trim();
      const split = raw.match(/^(.+?)\s*:\s*(.*)$/);
      current = { name: (split?.[1] || raw).trim(), headingValue: split?.[2] || "", lines: [] };
      sections.push(current);
      continue;
    }
    if (current) current.lines.push(line);
  }

  if (!sections.length) return null;

  const items: ParsedPreview["items"] = [];
  const warnings: string[] = [];
  for (const section of sections) {
    const unitMatch = matchExactUnit(section.name, units);
    const allLines = [section.headingValue, ...section.lines].filter(Boolean);
    const status = detectStatus(allLines.join(" "));
    const detailRows = section.lines
      .map((line) => {
        const match = line.match(/^[-•]\s*(.+?)\s*[:=]\s*(.+)$/);
        if (!match) return null;
        return { label: match[1].trim(), value: match[2].trim(), parsed: amountFromLine(match[2]) };
      })
      .filter((row): row is { label: string; value: string; parsed: AmountResult | null } => row !== null);

    const totalRow = detailRows.find((row) => /\b(total|jumlah)\b/i.test(row.label));
    const componentRows = detailRows.filter((row) => !/\b(total|jumlah)\b/i.test(row.label) && row.parsed);
    const headingAmount = amountFromLine(section.headingValue);
    const totalAmount = totalRow?.parsed || headingAmount;
    const detailAmount = componentRows.length
      ? componentRows.reduce((sum, row) => sum + (row.parsed?.amount || 0), 0)
      : null;
    const amount = status ? null : (totalAmount?.amount ?? detailAmount);
    const amountWarnings = [
      ...(totalRow?.parsed?.warning ? [totalRow.parsed.warning] : []),
      ...(headingAmount?.warning ? [headingAmount.warning] : []),
      ...componentRows.flatMap((row) => row.parsed?.warning ? [row.parsed.warning] : [])
    ];
    const itemWarnings: string[] = [];
    if (!reportDate) itemWarnings.push("Tanggal laporan belum dikenali.");
    if (!unitMatch.unit) itemWarnings.push("Unit belum terdaftar. Direkomendasikan sebagai unit baru; konfirmasi sebelum dibuat.");
    if (!status && amount === null) itemWarnings.push("Nominal belum ditemukan.");
    if (totalAmount && detailAmount !== null && totalAmount.amount !== detailAmount) {
      itemWarnings.push("Total berbeda dari penjumlahan rincian. Periksa angka total dan rincian.");
    }
    itemWarnings.push(...amountWarnings);

    const detailDescription = detailRows
      .filter((row) => row.parsed)
      .map((row) => `${row.label}: Rp${row.parsed!.amount.toLocaleString("id-ID")}`)
      .join(" · ");
    const description = detailDescription || section.headingValue || section.name;
    const evidenceText = [section.name + (section.headingValue ? `: ${section.headingValue}` : ""), ...section.lines].join("\n");
    const reportStatus = status || (amount !== null ? "reported" : "missing");

    items.push({
      sourcePosition: 0,
      reportDate,
      unitId: unitMatch.unit?.id || null,
      unitName: unitMatch.unit?.name || section.name,
      transactionType: "income",
      amount: amount ?? null,
      reportStatus,
      reviewStatus: itemWarnings.length ? "needs_review" : "pending",
      confidence: Math.max(0.2, Math.min(0.99, (unitMatch.unit ? 0.99 : 0.45) + (reportDate ? 0.2 : 0) + (amount !== null || status ? 0.2 : 0) - itemWarnings.length * 0.05)),
      duplicateOf: null,
      conflict: false,
      warnings: itemWarnings,
      evidenceText,
      description
    });
  }

  if (items.length !== 12) warnings.push(`Ditemukan ${items.length} bagian unit. Periksa apakah semua unit dalam laporan sudah terbaca.`);
  return { messages, items, warnings };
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

  const structured = parseMoneyReport(normalizedRaw, messages, units);
  if (structured) return structured;

  const items: ParsedPreview["items"] = [];
  const warnings: string[] = [];
  for (const message of messages) {
    const lines = message.text.split("\n").map((line) => line.trim()).filter(Boolean);
    const wholeStatus = detectStatus(message.text);
    const wholeMatch = matchUnit(message.text, units);

    if (wholeMatch.unit) {
      const amountLines = lines.filter((line) => amountFromLine(line) !== null);
      const amountCandidates = amountLines.map((line) => amountFromLine(line)).filter((v): v is AmountResult => v !== null);
      const amount = wholeStatus ? null : (amountCandidates.length ? amountCandidates[amountCandidates.length - 1].amount : null);
      const reportDate = detectReportDate(message.text, message.timestamp);
      const itemWarnings: string[] = [];
      if (!reportDate) itemWarnings.push("Tanggal laporan belum dikenali.");
      if (!wholeStatus && amount === null) itemWarnings.push("Nominal belum ditemukan.");
      if (amountCandidates.length > 1) itemWarnings.push("Beberapa nominal ditemukan dalam satu pesan. Periksa rincian dan total.");
      const line = amountLines[amountLines.length - 1] || lines[0] || message.text;
      const reportStatus = wholeStatus || (amount !== null ? "reported" : "missing");
      items.push({
        sourcePosition: message.position,
        reportDate,
        unitId: wholeMatch.unit.id,
        unitName: wholeMatch.unit.name,
        transactionType: /\b(pengeluaran|belanja|biaya)\b/i.test(message.text) ? "expense" : "income",
        amount,
        reportStatus,
        reviewStatus: itemWarnings.length ? "needs_review" : "pending",
        confidence: Math.max(0.1, Math.min(0.99, wholeMatch.confidence + (reportDate ? 0.2 : 0) + (amount !== null || wholeStatus ? 0.2 : 0) - itemWarnings.length * 0.08)),
        duplicateOf: null,
        conflict: false,
        warnings: itemWarnings,
        evidenceText: message.text,
        description: line
      });
      continue;
    }

    for (const line of lines) {
      const status = detectStatus(line);
      const { unit, confidence: unitConfidence } = matchUnit(line, units);
      const amountResult = amountFromLine(line);
      const amount = amountResult?.amount ?? null;
      const date = detectReportDate(line, message.timestamp);
      const likelyReport = Boolean(unit || status || amount !== null || /\b(total|pendapatan|omset|pemasukan|setoran)\b/i.test(line));
      if (!likelyReport) continue;
      const itemWarnings: string[] = [];
      if (!unit) itemWarnings.push("Unit belum dikenali. Pilih unit secara manual.");
      if (!date) itemWarnings.push("Tanggal laporan belum dikenali.");
      if (status && amount !== null) itemWarnings.push("Baris berisi status dan nominal; periksa apakah keduanya memang satu laporan.");
      if (!status && amount === null) itemWarnings.push("Nominal belum ditemukan.");
      if (amountResult?.warning) itemWarnings.push(amountResult.warning);
      items.push({
        sourcePosition: message.position,
        reportDate: date,
        unitId: unit?.id || null,
        unitName: unit?.name || null,
        transactionType: /\b(pengeluaran|belanja|biaya)\b/i.test(line) ? "expense" : "income",
        amount: status ? null : amount,
        reportStatus: status || (amount !== null ? "reported" : "missing"),
        reviewStatus: itemWarnings.length ? "needs_review" : "pending",
        confidence: Math.max(0.1, Math.min(0.99, (unit ? unitConfidence : 0.2) + (date ? 0.2 : 0) + (amount !== null || status ? 0.2 : 0) - itemWarnings.length * 0.08)),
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
