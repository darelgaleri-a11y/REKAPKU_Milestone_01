import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "npm:zod@3.24.2";

const PROMPT_VERSION = "rekapku-ai-explainer-v1.0.0";
const POLICY_VERSION = "2026-11-v1";
const configuredOrigins = (Deno.env.get("APP_ORIGIN") ?? "")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean)
  .flatMap((value) => {
    try {
      const parsed = new URL(value);
      if (parsed.protocol !== "https:" && parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1") return [];
      return [parsed.origin];
    } catch {
      return [];
    }
  });
const allowedOrigins = new Set(configuredOrigins);
const baseResponseHeaders = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer"
};
function corsHeadersFor(origin: string | null) {
  return {
    ...baseResponseHeaders,
    ...(origin && allowedOrigins.has(origin) ? { "Access-Control-Allow-Origin": origin } : {}),
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "600",
    "Vary": "Origin"
  };
}
const metricSchema = z.object({
  filters: z.object({ start_date: z.string().date(), end_date: z.string().date(), unit_filter: z.enum(["all","selected"]) }).strict(),
  comparison: z.object({
    start_date: z.string().date(), end_date: z.string().date(),
    current_income: z.number().int().nonnegative().safe(), previous_income: z.number().int().nonnegative().safe(),
    delta: z.number().int().safe(), growth_pct: z.number().finite().nullable(),
    current_expense: z.number().int().nonnegative().safe(), previous_expense: z.number().int().nonnegative().safe()
  }).strict(),
  totals: z.object({
    income: z.number().int().nonnegative().safe(), expense: z.number().int().nonnegative().safe(),
    difference: z.number().int().safe(), transaction_count: z.number().int().nonnegative().safe(),
    active_days: z.number().int().nonnegative().safe(), average_income_per_active_day: z.number().int().nonnegative().safe()
  }).strict(),
  daily: z.array(z.object({
    date: z.string().date(), income: z.number().int().nonnegative().safe(),
    expense: z.number().int().nonnegative().safe(), transaction_count: z.number().int().nonnegative().safe()
  }).strict()).max(366),
  units: z.array(z.object({
    label: z.string().regex(/^Unit [1-9][0-9]*$/), income: z.number().int().nonnegative().safe(),
    expense: z.number().int().nonnegative().safe(), contribution_pct: z.number().min(0).max(100),
    transaction_count: z.number().int().nonnegative().safe()
  }).strict()).max(100),
  coverage: z.object({
    expected_pairs: z.number().int().nonnegative().safe(), reported_pairs: z.number().int().nonnegative().safe(),
    missing_pairs: z.number().int().nonnegative().safe(), holiday_pairs: z.number().int().nonnegative().safe(),
    closed_pairs: z.number().int().nonnegative().safe(), percentage: z.number().min(0).max(100).nullable(),
    conflicts: z.number().int().nonnegative().safe(), pending_reviews: z.number().int().nonnegative().safe()
  }).strict(),
  data_quality: z.object({ score: z.number().min(0).max(100), confidence: z.number().min(0).max(1), notes_count: z.number().int().nonnegative().safe() }).strict(),
  dataset_hash: z.string().regex(/^[a-f0-9]{8,128}$/)
}).strict();
const requestSchema = z.object({ policy_version: z.literal(POLICY_VERSION), metrics: metricSchema }).strict();
const insightSchema = z.object({
  type: z.enum(["comparison","trend","contribution","anomaly","coverage","recommendation"]),
  title: z.string().min(4).max(120),
  summary: z.string().min(12).max(700),
  severity: z.enum(["info","watch","important"]),
  recommendation: z.string().min(8).max(500),
  limitations: z.string().min(8).max(400)
}).strict();
const responseSchema = z.object({
  summary: z.string().min(12).max(900),
  insights: z.array(insightSchema).min(1).max(8)
}).strict();

function json(body: unknown, status = 200, origin: string | null = null) {
  return new Response(JSON.stringify(body), { status, headers: corsHeadersFor(origin) });
}
async function readRequestBodyLimited(req: Request, maxBytes: number): Promise<string | null> {
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { throw new Error("Body harus menggunakan encoding UTF-8 yang valid."); }
}
async function readResponseTextLimited(response: Response, maxBytes: number): Promise<string | null> {
  const length = Number(response.headers.get("Content-Length") ?? "0");
  if (Number.isFinite(length) && length > maxBytes) return null;
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) { await reader.cancel(); return null; }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}
function containsNumericClaim(value: unknown): boolean {
  if (typeof value === "string") return /\d|Rp\s?\d|%/.test(value);
  if (Array.isArray(value)) return value.some(containsNumericClaim);
  if (value && typeof value === "object") return Object.values(value).some(containsNumericClaim);
  return false;
}
function safeModelText(text: string): string {
  return text.replace(/<[^>]*>/g, "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim();
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  const respond = (body: unknown, status = 200) => json(body, status, origin);
  if (origin && !allowedOrigins.has(origin)) {
    return new Response(JSON.stringify({ error: "Origin tidak diizinkan." }), {
      status: 403, headers: baseResponseHeaders
    });
  }
  if (allowedOrigins.size === 0) return respond({ error: "APP_ORIGIN belum dikonfigurasi pada Edge Function." }, 503);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeadersFor(origin) });
  if (req.method !== "POST") return respond({ error: "Method tidak diizinkan." }, 405);
  if (req.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return respond({ error: "Content-Type harus application/json." }, 415);
  }
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return respond({ error: "Autentikasi diperlukan." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const providerKey = Deno.env.get("OPENAI_API_KEY");
  const model = Deno.env.get("OPENAI_MODEL");
  if (!supabaseUrl || !anonKey || !serviceKey || !providerKey || !model) return respond({ error: "Konfigurasi server AI belum lengkap." }, 503);

  const authClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
  const { data: userData, error: authError } = await authClient.auth.getUser();
  if (authError || !userData.user) return respond({ error: "Sesi tidak valid atau telah berakhir." }, 401);
  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  const { data: profile, error: profileError } = await admin.from("profiles")
    .select("id,organization_id,role,is_active").eq("id", userData.user.id).maybeSingle();
  if (profileError || !profile || !profile.is_active) return respond({ error: "Profil organisasi aktif tidak ditemukan." }, 403);
  if (!["owner", "admin", "reviewer", "viewer"].includes(profile.role)) return respond({ error: "Role akun tidak memiliki akses analisis laporan." }, 403);

  const { data: consent, error: consentError } = await admin.from("cloud_ai_consents")
    .select("enabled,policy_version,scopes,revoked_at").eq("organization_id", profile.organization_id).maybeSingle();
  if (consentError || !consent?.enabled || consent.revoked_at || consent.policy_version !== POLICY_VERSION ||
      !Array.isArray(consent.scopes) || !consent.scopes.includes("aggregated_financial_metrics") ||
      !consent.scopes.includes("qualitative_ai_explanation")) {
    return respond({ error: "Persetujuan Cloud AI organisasi tidak aktif atau versinya sudah berubah." }, 403);
  }

  const contentLengthHeader = req.headers.get("Content-Length");
  if (contentLengthHeader !== null) {
    const declaredLength = Number(contentLengthHeader);
    if (!Number.isSafeInteger(declaredLength) || declaredLength < 0) {
      return respond({ error: "Content-Length tidak valid." }, 400);
    }
    if (declaredLength > 65536) return respond({ error: "Payload terlalu besar. Batas maksimum 64 KB." }, 413);
  }
  let raw: unknown;
  try {
    const bodyText = await readRequestBodyLimited(req, 65536);
    if (bodyText === null) return respond({ error: "Payload terlalu besar. Batas maksimum 64 KB." }, 413);
    raw = JSON.parse(bodyText);
  } catch { return respond({ error: "Body JSON tidak valid atau encoding tidak valid." }, 400); }
  const parsedRequest = requestSchema.safeParse(raw);
  if (!parsedRequest.success) return respond({ error: "Payload analisis tidak sesuai schema yang diizinkan." }, 400);
  const metrics = parsedRequest.data.metrics;
  if (metrics.filters.end_date < metrics.filters.start_date ||
      metrics.comparison.end_date < metrics.comparison.start_date ||
      metrics.daily.some((row, index, rows) => index > 0 && row.date <= rows[index - 1].date)) {
    return respond({ error: "Rentang tanggal atau urutan data tidak valid." }, 400);
  }
  const sumDailyIncome = metrics.daily.reduce((sum, row) => sum + row.income, 0);
  const sumDailyExpense = metrics.daily.reduce((sum, row) => sum + row.expense, 0);
  const sumDailyCount = metrics.daily.reduce((sum, row) => sum + row.transaction_count, 0);
  const sumUnitIncome = metrics.units.reduce((sum, row) => sum + row.income, 0);
  const sumUnitExpense = metrics.units.reduce((sum, row) => sum + row.expense, 0);
  const sumUnitCount = metrics.units.reduce((sum, row) => sum + row.transaction_count, 0);
  const contributionSum = metrics.units.reduce((sum, row) => sum + row.contribution_pct, 0);
  const expectedGrowth = metrics.comparison.previous_income > 0
    ? ((metrics.comparison.current_income - metrics.comparison.previous_income) / metrics.comparison.previous_income) * 100
    : null;
  const growthMatches = expectedGrowth === null
    ? metrics.comparison.growth_pct === null
    : metrics.comparison.growth_pct !== null && Math.abs(metrics.comparison.growth_pct - expectedGrowth) < 0.02;
  if (metrics.totals.income !== metrics.comparison.current_income ||
      metrics.totals.expense !== metrics.comparison.current_expense ||
      metrics.totals.difference !== metrics.totals.income - metrics.totals.expense ||
      metrics.comparison.delta !== metrics.comparison.current_income - metrics.comparison.previous_income ||
      !growthMatches ||
      sumDailyIncome !== metrics.totals.income || sumDailyExpense !== metrics.totals.expense ||
      sumDailyCount !== metrics.totals.transaction_count ||
      sumUnitIncome !== metrics.totals.income || sumUnitExpense !== metrics.totals.expense ||
      sumUnitCount !== metrics.totals.transaction_count ||
      (metrics.totals.income > 0 && Math.abs(contributionSum - 100) > 1) ||
      metrics.daily.some((row) => row.date < metrics.filters.start_date || row.date > metrics.filters.end_date)) {
    return respond({ error: "Snapshot metrik tidak konsisten." }, 422);
  }

  const { error: reserveError } = await admin.rpc("reserve_cloud_ai_usage", {
    p_organization_id: profile.organization_id, p_user_id: userData.user.id,
    p_model_name: model, p_prompt_version: PROMPT_VERSION, p_dataset_hash: metrics.dataset_hash
  });
  if (reserveError) {
    if (reserveError.message.includes("CLOUD_AI_DAILY_LIMIT")) return respond({ error: "Batas penggunaan Cloud AI tercapai: 20 permintaan per pengguna dalam 24 jam." }, 429);
    return respond({ error: "Batas penggunaan AI tidak dapat diverifikasi." }, 503);
  }

  const systemPrompt = [
    "Anda adalah analis keuangan operasional REKAPKU.",
    "Jelaskan pola agregat keuangan dalam bahasa Indonesia yang lugas.",
    "Data input hanya agregat yang telah diminimalkan, bukan transaksi mentah.",
    "Jangan mengarang angka, tanggal, nama unit, atau penyebab.",
    "Jangan menyebut anomali sebagai kecurangan dan jangan menyebut selisih sebagai laba bersih.",
    "Jangan membuat klaim sebab-akibat. Tulis faktor sebagai hal yang perlu diperiksa.",
    "Output hanya JSON sesuai schema. Tidak ada angka, persentase, nominal, atau digit di teks output.",
    "Setiap insight wajib memiliki rekomendasi dan keterbatasan data.",
    "Jika data kurang, nyatakan ketidakpastian dan jangan memaksakan kesimpulan."
  ].join(" ");
  const userPrompt = JSON.stringify({
    task: "Berikan penjelasan kualitatif berdasarkan snapshot agregat ini. Jangan mengulang angka karena angka ditampilkan dari mesin lokal.",
    metrics
  });

  let providerResponse: Response;
  const providerAbort = new AbortController();
  const providerTimeout = setTimeout(() => providerAbort.abort(), 25000);
  try {
    providerResponse = await fetch("https://api.openai.com/v1/chat/completions", {
      signal: providerAbort.signal,
      method: "POST",
      headers: { Authorization: `Bearer ${providerKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model, temperature: 0.2, max_tokens: 1400,
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "rekapku_ai_explanation", strict: true,
            schema: {
              type: "object", additionalProperties: false,
              properties: {
                summary: { type: "string" },
                insights: { type: "array", minItems: 1, maxItems: 8, items: {
                  type: "object", additionalProperties: false,
                  properties: {
                    type: { type: "string", enum: ["comparison","trend","contribution","anomaly","coverage","recommendation"] },
                    title: { type: "string" }, summary: { type: "string" },
                    severity: { type: "string", enum: ["info","watch","important"] },
                    recommendation: { type: "string" }, limitations: { type: "string" }
                  },
                  required: ["type","title","summary","severity","recommendation","limitations"]
                } }
              },
              required: ["summary","insights"]
            }
          }
        },
        messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userPrompt }]
      })
    });
  } catch { return respond({ error: "Penyedia AI tidak dapat dihubungi atau melewati batas waktu. Analisis lokal tetap tersedia." }, 502); }
  finally { clearTimeout(providerTimeout); }
  if (!providerResponse.ok) {
    const status = providerResponse.status === 429 ? 429 : 502;
    return respond({ error: status === 429 ? "Kuota penyedia AI sedang penuh." : "Penyedia AI gagal memproses analisis." }, status);
  }
  let providerText: string | null;
  try { providerText = await readResponseTextLimited(providerResponse, 128 * 1024); }
  catch { providerText = null; }
  if (providerText === null) return respond({ error: "Respons penyedia AI melewati batas ukuran atau encoding tidak valid." }, 502);
  let providerBody: unknown;
  try { providerBody = JSON.parse(providerText); } catch { providerBody = null; }
  const content = (providerBody as { choices?: Array<{ message?: { content?: unknown } }> } | null)?.choices?.[0]?.message?.content;
  if (typeof content !== "string") return respond({ error: "Respons penyedia AI kosong atau tidak valid." }, 502);
  let candidate: unknown;
  try { candidate = JSON.parse(content); } catch { return respond({ error: "Respons AI bukan JSON yang valid." }, 502); }
  const parsedOutput = responseSchema.safeParse(candidate);
  if (!parsedOutput.success || containsNumericClaim(candidate)) return respond({ error: "Respons AI ditolak karena schema tidak valid atau memuat klaim angka." }, 502);
  const clean = {
    summary: safeModelText(parsedOutput.data.summary),
    insights: parsedOutput.data.insights.map((item) => ({
      ...item, title: safeModelText(item.title), summary: safeModelText(item.summary),
      recommendation: safeModelText(item.recommendation), limitations: safeModelText(item.limitations),
      id: crypto.randomUUID()
    }))
  };

  const { data: run, error: runError } = await admin.from("analysis_runs").insert({
    organization_id: profile.organization_id, requested_by: userData.user.id,
    period_start: metrics.filters.start_date, period_end: metrics.filters.end_date,
    comparison_start: metrics.comparison.start_date, comparison_end: metrics.comparison.end_date,
    filters: { unit_filter: metrics.filters.unit_filter },
    engine_type: "cloud_llm", model_name: model, prompt_version: PROMPT_VERSION,
    dataset_hash: metrics.dataset_hash, status: "completed",
    metrics_snapshot: metrics, consent_record: { policy_version: POLICY_VERSION, scopes: consent.scopes }
  }).select("id").single();
  if (runError || !run) return respond({ error: "Hasil AI tidak dapat disimpan ke riwayat server." }, 500);

  const insightRows = clean.insights.map((item) => ({
    organization_id: profile.organization_id, analysis_run_id: run.id,
    insight_type: item.type, title: item.title, summary: item.summary,
    severity: item.severity, confidence: metrics.data_quality.confidence,
    evidence: { dataset_hash: metrics.dataset_hash, evidence_source: "validated_client_aggregate_snapshot" },
    recommendation: { text: item.recommendation }, limitations: item.limitations
  }));
  const { data: savedInsights, error: insightError } = await admin.from("analysis_insights")
    .insert(insightRows).select("id");
  if (insightError || !savedInsights) {
    await admin.from("analysis_runs").delete().eq("id", run.id);
    return respond({ error: "Insight tidak dapat disimpan ke riwayat server." }, 500);
  }
  return respond({
    cloud_run_id: run.id, model_name: model, prompt_version: PROMPT_VERSION,
    summary: clean.summary,
    insights: clean.insights.map((item, index) => ({ ...item, id: savedInsights[index]?.id ?? item.id }))
  });
});
