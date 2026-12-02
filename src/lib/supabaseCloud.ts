// @ts-ignore -- Supabase dependency is intentionally provided by the application's package setup.
import { createClient } from "@supabase/supabase-js";
import type { AnalysisMetrics } from "../features/ai-analysis/analyticsTypes";

type SupabaseClient = ReturnType<typeof createClient>;

export const CLOUD_AI_POLICY_VERSION = "2026-11-v1";
export const CLOUD_AI_SCOPES = ["aggregated_financial_metrics", "qualitative_ai_explanation"] as const;

type ProfileRow = { id: string; organization_id: string; role: string; is_active: boolean };
type ConsentRow = {
  organization_id: string; consented_by: string; policy_version: string;
  scopes: string[]; enabled: boolean; consented_at: string; revoked_at: string | null;
};
export type CloudStatus = {
  configured: boolean; authenticated: boolean; email: string | null; role: string | null;
  canManageConsent: boolean; consentEnabled: boolean; policyVersion: string | null;
  consentedAt: string | null; organizationId: string | null;
};
export type CloudAIInsight = {
  id: string; type: "comparison" | "trend" | "contribution" | "anomaly" | "coverage" | "recommendation";
  title: string; summary: string; severity: "info" | "watch" | "important";
  recommendation: string; limitations: string;
};
export type CloudAIResponse = {
  cloud_run_id: string; model_name: string; prompt_version: string;
  summary: string; insights: CloudAIInsight[];
};

const url = import.meta.env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, "");
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
let client: SupabaseClient | null = null;
const memorySession = new Map<string, string>();
const memoryStorage = {
  getItem: (key: string) => memorySession.get(key) ?? null,
  setItem: (key: string, value: string) => { memorySession.set(key, value); },
  removeItem: (key: string) => { memorySession.delete(key); }
};

function getSessionStorage(): Storage {
  try {
    const storage = window.sessionStorage;
    const probe = "__rekapku_session_probe__";
    storage.setItem(probe, "1");
    storage.removeItem(probe);
    return storage;
  } catch {
    // Private browsing or strict storage settings: retain auth only in memory.
    return memoryStorage as Storage;
  }
}

function getClient(): SupabaseClient {
  if (!url || !anonKey) throw new Error("Supabase belum dikonfigurasi. Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY.");
  if (!client) client = createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      // Session-scoped storage reduces token persistence on shared/public devices.
      storage: getSessionStorage()
    }
  });
  return client;
}

export function getSupabaseClient(): SupabaseClient { return getClient(); }

export function isCloudConfigured(): boolean { return Boolean(url && anonKey); }
export async function cloudSignIn(email: string, password: string): Promise<void> {
  if (!email.trim() || !password) throw new Error("Email dan password wajib diisi.");
  const { error } = await getClient().auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(error.message);
}
export async function cloudSignOut(): Promise<void> {
  const { error } = await getClient().auth.signOut();
  if (error) throw new Error(error.message);
}
export async function getCloudStatus(): Promise<CloudStatus> {
  if (!isCloudConfigured()) return {
    configured: false, authenticated: false, email: null, role: null,
    canManageConsent: false, consentEnabled: false, policyVersion: null,
    consentedAt: null, organizationId: null
  };
  const supabase = getClient();
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw new Error(sessionError.message);
  if (!session?.user) return {
    configured: true, authenticated: false, email: null, role: null,
    canManageConsent: false, consentEnabled: false, policyVersion: null,
    consentedAt: null, organizationId: null
  };
  const { data: profile, error: profileError } = await supabase.from("profiles")
    .select("id,organization_id,role,is_active").eq("id", session.user.id).maybeSingle<ProfileRow>();
  if (profileError) throw new Error(`Profil cloud tidak dapat dibaca: ${profileError.message}`);
  if (!profile || !profile.is_active) throw new Error("Akun belum memiliki profil organisasi aktif. Minta owner menyiapkan profil di Supabase.");
  const { data: consent, error: consentError } = await supabase.from("cloud_ai_consents")
    .select("organization_id,consented_by,policy_version,scopes,enabled,consented_at,revoked_at")
    .eq("organization_id", profile.organization_id).maybeSingle<ConsentRow>();
  if (consentError) throw new Error(`Status persetujuan Cloud AI tidak dapat dibaca: ${consentError.message}`);
  const enabled = Boolean(consent?.enabled && !consent.revoked_at &&
    consent.policy_version === CLOUD_AI_POLICY_VERSION &&
    consent.scopes.includes("aggregated_financial_metrics") &&
    consent.scopes.includes("qualitative_ai_explanation"));
  return {
    configured: true, authenticated: true, email: session.user.email ?? null, role: profile.role,
    canManageConsent: profile.role === "owner" || profile.role === "admin",
    consentEnabled: enabled, policyVersion: consent?.policy_version ?? null,
    consentedAt: consent?.consented_at ?? null, organizationId: profile.organization_id
  };
}
export async function saveCloudConsent(): Promise<void> {
  const supabase = getClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) throw new Error("Login diperlukan untuk mengaktifkan Cloud AI.");
  const { data: profile, error: profileError } = await supabase.from("profiles")
    .select("organization_id,role,is_active").eq("id", user.id).maybeSingle<Pick<ProfileRow,"organization_id"|"role"|"is_active">>();
  if (profileError) throw new Error(profileError.message);
  if (!profile?.is_active || !["owner","admin"].includes(profile.role)) throw new Error("Hanya owner/admin aktif yang dapat mengubah persetujuan Cloud AI.");
  const now = new Date().toISOString();
  const row = {
    organization_id: profile.organization_id, consented_by: user.id,
    policy_version: CLOUD_AI_POLICY_VERSION, scopes: [...CLOUD_AI_SCOPES],
    enabled: true, consented_at: now, revoked_at: null, updated_at: now
  };
  const consentsTable: any = supabase.from("cloud_ai_consents");
  const { error } = await consentsTable.upsert(row, { onConflict: "organization_id" });
  if (error) throw new Error(`Persetujuan gagal disimpan: ${error.message}`);
}
export async function revokeCloudConsent(): Promise<void> {
  const supabase = getClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) throw new Error("Login diperlukan.");
  const { data: profile, error: profileError } = await supabase.from("profiles")
    .select("organization_id,role,is_active").eq("id", user.id).maybeSingle<Pick<ProfileRow,"organization_id"|"role"|"is_active">>();
  if (profileError) throw new Error(profileError.message);
  if (!profile?.is_active || !["owner","admin"].includes(profile.role)) throw new Error("Hanya owner/admin aktif yang dapat mencabut persetujuan Cloud AI.");
  const revokedAt = new Date().toISOString();
  const consentsTable: any = supabase.from("cloud_ai_consents");
  const { error } = await consentsTable.update({
    enabled: false, revoked_at: revokedAt, updated_at: revokedAt
  }).eq("organization_id", profile.organization_id);
  if (error) throw new Error(`Pencabutan persetujuan gagal: ${error.message}`);
}
export async function invokeCloudGateway(metrics: MinimizedCloudMetrics): Promise<CloudAIResponse> {
  const supabase = getClient();
  const { data, error } = await supabase.functions.invoke("ai-analysis", {
    body: { policy_version: CLOUD_AI_POLICY_VERSION, metrics }
  });
  if (error) throw new Error(error.message || "AI Gateway gagal dihubungi.");
  return data as CloudAIResponse;
}

export type MinimizedCloudMetrics = {
  filters: { start_date: string; end_date: string; unit_filter: "all" | "selected" };
  comparison: { start_date: string; end_date: string; current_income: number; previous_income: number; delta: number; growth_pct: number | null; current_expense: number; previous_expense: number };
  totals: { income: number; expense: number; difference: number; transaction_count: number; active_days: number; average_income_per_active_day: number };
  daily: Array<{ date: string; income: number; expense: number; transaction_count: number }>;
  units: Array<{ label: string; income: number; expense: number; contribution_pct: number; transaction_count: number }>;
  coverage: { expected_pairs: number; reported_pairs: number; missing_pairs: number; holiday_pairs: number; closed_pairs: number; percentage: number | null; conflicts: number; pending_reviews: number };
  data_quality: { score: number; confidence: number; notes_count: number };
  dataset_hash: string;
};

export function minimizeMetrics(metrics: AnalysisMetrics): MinimizedCloudMetrics {
  if (metrics.daily.length > 366) throw new Error("Cloud AI membatasi tren hingga 366 hari. Pilih periode yang lebih pendek; analisis lokal tetap dapat memakai rentang lebih panjang.");
  if (metrics.units.length > 100) throw new Error("Cloud AI membatasi ringkasan hingga 100 unit usaha. Gunakan filter unit untuk mempersempit analisis.");
  return {
    filters: { start_date: metrics.filters.startDate, end_date: metrics.filters.endDate, unit_filter: metrics.filters.unitId ? "selected" : "all" },
    comparison: {
      start_date: metrics.comparison.startDate, end_date: metrics.comparison.endDate,
      current_income: metrics.comparison.currentIncome, previous_income: metrics.comparison.previousIncome,
      delta: metrics.comparison.delta, growth_pct: metrics.comparison.growthPct,
      current_expense: metrics.comparison.currentExpense, previous_expense: metrics.comparison.previousExpense
    },
    totals: {
      income: metrics.totals.income, expense: metrics.totals.expense, difference: metrics.totals.difference,
      transaction_count: metrics.totals.transactionCount, active_days: metrics.totals.activeDays,
      average_income_per_active_day: Math.round(metrics.totals.averageIncomePerActiveDay)
    },
    daily: metrics.daily.map((row) => ({ date: row.key, income: row.income, expense: row.expense, transaction_count: row.count })),
    units: metrics.units.map((row, index) => ({
      label: `Unit ${index + 1}`, income: row.income, expense: row.expense,
      contribution_pct: Number((row.contribution * 100).toFixed(2)), transaction_count: row.count
    })),
    coverage: {
      expected_pairs: metrics.coverage.expectedPairs, reported_pairs: metrics.coverage.reportedPairs,
      missing_pairs: metrics.coverage.missingPairs, holiday_pairs: metrics.coverage.holidayPairs,
      closed_pairs: metrics.coverage.closedPairs, percentage: metrics.coverage.percentage,
      conflicts: metrics.coverage.conflicts, pending_reviews: metrics.coverage.pendingReviews
    },
    data_quality: { score: metrics.dataQuality.score, confidence: metrics.dataQuality.confidence, notes_count: metrics.dataQuality.notes.length },
    dataset_hash: metrics.datasetHash
  };
}

export async function submitCloudInsightFeedback(insightId: string, feedback: "helpful" | "not_accurate"): Promise<void> {
  const { error } = await (getClient() as any).rpc("set_analysis_feedback", { p_insight_id: insightId, p_feedback: feedback });
  if (error) throw new Error(`Feedback cloud gagal disimpan: ${error.message}`);
}
