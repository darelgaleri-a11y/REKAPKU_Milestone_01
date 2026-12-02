export type Unit = { id: string; name: string; aliases: string[] };
export type Detail = { label: string; amount: number | null };
export type Candidate = {
  id: string;
  date: string | null;
  unitId: string | null;
  unitName: string | null;
  type: "income" | "expense";
  amount: number | null;
  details: Detail[];
  special: "LIBUR" | "TUTUP" | "TIDAK LAPOR" | null;
  source: string;
  line: number;
  issues: string[];
  duplicate: boolean;
  conflict: boolean;
  approved?: boolean;
};

type Draft = {
  unitName: string;
  inlineAmount: number | null;
  hasInlineAmount: boolean;
  details: Detail[];
  sourceLines: string[];
  line: number;
};

const MONTHS: Record<string, number> = {
  januari: 1, jan: 1, februari: 2, feb: 2, maret: 3, mar: 3,
  april: 4, apr: 4, mei: 5, juni: 6, jun: 6, juli: 7, jul: 7,
  agustus: 8, agu: 8, agt: 8, september: 9, sep: 9,
  oktober: 10, okt: 10, november: 11, nov: 11, desember: 12, des: 12
};

export const createId = () => typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
  ? crypto.randomUUID()
  : "rk-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);

const norm = (s: string) => s.normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLocaleLowerCase("id-ID")
  .replace(/[^a-z0-9]+/g, " ")
  .trim()
  .replace(/\s+/g, " ");

function makeDate(year: number, month: number, day: number): string | null {
  if (year < 100) year += year >= 70 ? 1900 : 2000;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return [String(year).padStart(4, "0"), String(month).padStart(2, "0"), String(day).padStart(2, "0")].join("-");
}

export function dateOf(value: string): string | null {
  const named = value.match(/\b(\d{1,2})\s+(januari|jan|februari|feb|maret|mar|april|apr|mei|juni|jun|juli|jul|agustus|agu|agt|september|sep|oktober|okt|november|nov|desember|des)\s+(\d{2,4})\b/i);
  if (named) return makeDate(Number(named[3]), MONTHS[named[2].toLowerCase()], Number(named[1]));
  const iso = value.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) return makeDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const numeric = value.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/);
  if (numeric) return makeDate(Number(numeric[3]), Number(numeric[2]), Number(numeric[1]));
  return null;
}

function parseAmount(value: string): number | null {
  const digits = value.replace(/[^0-9]/g, "");
  if (!digits) return null;
  const amount = Number(digits);
  return Number.isSafeInteger(amount) ? amount : null;
}

function resolveUnit(name: string, units: Unit[]): Unit | undefined {
  const wanted = norm(name);
  if (!wanted) return undefined;
  return units.find((unit) => [unit.name, ...unit.aliases].some((alias) => {
    const candidate = norm(alias);
    return candidate !== "" && candidate === wanted;
  }));
}

function findUnitInText(text: string, units: Unit[]): Unit | undefined {
  const normalized = " " + norm(text) + " ";
  return [...units]
    .sort((a, b) => Math.max(b.name.length, ...b.aliases.map((x) => x.length)) - Math.max(a.name.length, ...a.aliases.map((x) => x.length)))
    .find((unit) => [unit.name, ...unit.aliases].some((alias) => {
      const candidate = norm(alias);
      return candidate && normalized.includes(" " + candidate + " ");
    }));
}

function detectSpecial(text: string): Candidate["special"] {
  const value = norm(text);
  if (/\b(tidak lapor|belum lapor|tidak ada laporan|no report)\b/.test(value)) return "TIDAK LAPOR";
  if (/\b(libur|hari libur)\b/.test(value)) return "LIBUR";
  if (/\b(tutup|ditutup)\b/.test(value)) return "TUTUP";
  return null;
}

function detectType(text: string): Candidate["type"] {
  const value = norm(text);
  return /\b(uang keluar|pengeluaran|belanja|biaya|expense)\b/.test(value) ? "expense" : "income";
}

function finalizeDraft(
  draft: Draft,
  reportDate: string | null,
  type: Candidate["type"],
  units: Unit[]
): Candidate {
  const unit = resolveUnit(draft.unitName, units);
  const totalDetail = draft.details.find((detail) => /^(total|jumlah|total uang masuk|total pemasukan|total uang keluar)$/.test(norm(detail.label)));
  const componentDetails = draft.details.filter((detail) => detail !== totalDetail);
  const numericComponents = componentDetails.filter((detail) => detail.amount !== null);
  const allComponentsHaveAmount = componentDetails.length > 0 && numericComponents.length === componentDetails.length;
  const componentSum = allComponentsHaveAmount
    ? numericComponents.reduce((sum, detail) => sum + (detail.amount ?? 0), 0)
    : null;

  let amount: number | null = null;
  if (draft.hasInlineAmount) amount = draft.inlineAmount;
  else if (totalDetail) amount = totalDetail.amount;
  else if (allComponentsHaveAmount) amount = componentSum;

  const issues: string[] = [];
  const date = reportDate ?? dateOf(draft.sourceLines.join("\n"));
  if (!date) issues.push("Tanggal laporan belum dikenali.");
  if (!unit) issues.push(draft.unitName ? "Unit belum terdaftar di master unit; cocokkan alias." : "Unit belum dikenali.");
  if (amount === null && !detectSpecial(draft.sourceLines.join("\n"))) {
    issues.push(componentDetails.length && numericComponents.length
      ? "Rincian belum lengkap; nominal parsial tidak dijumlahkan."
      : "Nominal belum dicantumkan; jangan dianggap Rp0.");
  }
  if (totalDetail && componentSum !== null && totalDetail.amount !== componentSum) {
    issues.push("Total berbeda dari penjumlahan rincian; periksa kembali.");
  }
  if (draft.hasInlineAmount && totalDetail && draft.inlineAmount !== totalDetail.amount) {
    issues.push("Nominal pada judul berbeda dari rincian total.");
  }
  if (componentDetails.length && numericComponents.length !== componentDetails.length && amount !== null) {
    issues.push("Ada rincian tanpa nominal; total perlu diverifikasi.");
  }

  const source = draft.sourceLines.join("\n");
  return {
    id: createId(),
    date,
    unitId: unit?.id ?? null,
    unitName: draft.unitName || null,
    type,
    amount,
    details: draft.details,
    special: detectSpecial(source),
    source,
    line: draft.line,
    issues,
    duplicate: false,
    conflict: false
  };
}

function parseNumberedReport(text: string, units: Unit[], lineOffset = 0): Candidate[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const reportDate = dateOf(text);
  const reportType = detectType(lines.slice(0, 4).join(" "));
  const drafts: Draft[] = [];
  let current: Draft | null = null;

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) return;

    const heading = line.match(/^\s*\d+\s*[.)]\s*(.*?)\s*$/);
    if (heading) {
      const entry = heading[1].trim();
      const colon = entry.indexOf(":");
      const unitName = (colon >= 0 ? entry.slice(0, colon) : entry).trim();
      const rawAmount = colon >= 0 ? entry.slice(colon + 1).trim() : "";
      current = {
        unitName,
        inlineAmount: rawAmount ? parseAmount(rawAmount) : null,
        hasInlineAmount: rawAmount.length > 0,
        details: [],
        sourceLines: [line],
        line: lineOffset + index + 1
      };
      drafts.push(current);
      return;
    }

    const detail = line.match(/^[-•*]\s*(.*?)\s*[:=]\s*(.*?)\s*$/);
    if (detail && current) {
      current.details.push({ label: detail[1].trim(), amount: parseAmount(detail[2]) });
      current.sourceLines.push(line);
    }
  });

  return drafts.map((draft) => finalizeDraft(draft, reportDate, reportType, units));
}

function parseFreeform(text: string, units: Unit[], lineOffset = 0): Candidate[] {
  const source = text.trim();
  if (!source) return [];
  const unit = findUnitInText(source, units);
  const explicitUnit = source.match(/(?:unit|usaha|cabang)\s*[:=-]\s*([^\r\n,;]+)/i);
  const unitName = unit?.name ?? explicitUnit?.[1]?.trim() ?? "";
  const matches = [...source.matchAll(/(?:total(?:\s+(?:pemasukan|pendapatan|pengeluaran|uang masuk|uang keluar))?|jumlah|nominal|pemasukan|pendapatan|pengeluaran|omzet)\s*[:=]\s*(?:rp\.?\s*)?([0-9][0-9.,]*)/gi)];
  const rpMatches = [...source.matchAll(/\brp\.?\s*([0-9][0-9.,]*)/gi)];
  const values = (matches.length ? matches : rpMatches).map((match) => parseAmount(match[1])).filter((value): value is number => value !== null);
  const unique = [...new Set(values)];
  const special = detectSpecial(source);
  const relevant = Boolean(dateOf(source) || unitName || unique.length || special || /laporan|pemasukan|pendapatan|pengeluaran|omzet/i.test(source));
  if (!relevant) return [];

  const issues: string[] = [];
  if (!dateOf(source)) issues.push("Tanggal laporan belum dikenali.");
  if (!unit) issues.push("Unit belum terdaftar di master unit; cocokkan alias.");
  if (!special && unique.length !== 1) issues.push(unique.length ? "Beberapa nominal ditemukan; tentukan total." : "Nominal belum dikenali.");

  return [{
    id: createId(),
    date: dateOf(source),
    unitId: unit?.id ?? null,
    unitName: unitName || null,
    type: detectType(source),
    amount: unique.length === 1 ? unique[0] : null,
    details: [],
    special,
    source,
    line: lineOffset + 1,
    issues,
    duplicate: false,
    conflict: false
  }];
}

type ReportBlock = { text: string; startLine: number };

function hasNumberedEntries(lines: string[]): boolean {
  return lines.some((line) => /^\s*\d+\s*[.)]\s*/.test(line));
}

function isReportHeader(line: string): boolean {
  return /^(?:list\s+)?uang\s+(?:masuk|keluar)\b/i.test(line.trim())
    || /^laporan(?:\s|:|-)/i.test(line.trim());
}

function splitReports(text: string): ReportBlock[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const reports: ReportBlock[] = [];
  let current: string[] = [];
  let startLine = 1;

  const flush = () => {
    const content = current.join("\n").trim();
    if (content) reports.push({ text: content, startLine });
    current = [];
  };

  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (/^(?:-{3,}|={3,}|_{3,})$/.test(trimmed)) {
      flush();
      startLine = index + 2;
      return;
    }

    const alreadyHasEntries = hasNumberedEntries(current);
    const beginsNextReport = alreadyHasEntries
      && (isReportHeader(trimmed) || Boolean(dateOf(trimmed)));

    if (beginsNextReport) {
      flush();
      startLine = index + 1;
    } else if (current.length === 0) {
      startLine = index + 1;
    }

    current.push(line);
  });

  flush();
  return reports;
}

export function countReports(text: string): number {
  return splitReports(text).length;
}

export function parseChat(text: string, units: Unit[]): Candidate[] {
  const reports = splitReports(text);
  const candidates = reports.flatMap((report) => {
    const numbered = parseNumberedReport(report.text, units, report.startLine - 1);
    return numbered.length
      ? numbered
      : parseFreeform(report.text, units, report.startLine - 1);
  });
  const seen = new Map<string, Candidate>();

  for (const candidate of candidates) {
    if (!candidate.date || !candidate.unitName) continue;
    const unitKey = candidate.unitId ?? norm(candidate.unitName);
    const key = [candidate.date, unitKey, candidate.type].join("|");
    const previous = seen.get(key);
    if (previous) {
      if (previous.amount === candidate.amount && previous.special === candidate.special) {
        candidate.duplicate = true;
        candidate.issues.push("Duplikat pada batch impor untuk tanggal dan unit yang sama.");
      } else {
        candidate.conflict = true;
        candidate.issues.push("Konflik pada batch impor: unit dan tanggal sama memiliki nilai berbeda.");
      }
    } else {
      seen.set(key, candidate);
    }
  }
  return candidates;
}
