# Milestone 05 — Local Analytics & AI Analysis

## Scope implemented
- Deterministic local analytics based on the M04 report aggregator.
- Only confirmed, positive, non-soft-deleted ledger transactions enter financial metrics.
- Equal-length immediately preceding period comparison, nominal delta and growth percentage.
- Zero previous-period income returns `N/A` growth instead of infinity.
- Per-unit income contribution and concentration insight.
- Daily/monthly trend data and robust median/MAD anomaly candidates.
- Coverage from explicit imported report markers only. Calendar gaps are not assumed to be missed reports because no reporting schedule is configured.
- Data quality score and confidence indicator with explanatory notes.
- Offline local insight builder with evidence, recommendation and limitations.
- AI Analysis page with date/unit filters, KPI, comparison, coverage, trend, evidence drill-down, feedback and local history.
- Analysis run and insight history persisted in Dexie schema v4.
- Backup schema v4 includes analysis history and can restore legacy schema v3 backups by validating the old checksum then migrating missing history tables as empty.

## Guardrails
1. No raw WhatsApp text, sender, phone number or source message is sent to a model.
2. M05 does not call a cloud LLM. All insight content is produced locally from metrics.
3. Analytics engine owns all amounts, ratios, comparisons and anomaly candidates.
4. Insight cards carry evidence and limitations. No evidence-free numeric claim is generated.
5. Anomaly is labelled "perlu diperiksa", never fraud or cheating.
6. Selisih pemasukan is not called net profit.
7. Days without explicit report markers are not treated as zero income or missing reports.
8. AI analysis cannot mutate the transaction ledger.

## Verification
- Unit tests cover equal-length comparison windows, year boundaries, zero denominator, evidence-backed insights and anomaly candidate output.
- Full React/Vite build and Vitest suite require dependencies installed; execution status is recorded in VERIFICATION.md.

## Not included
- Cloud LLM gateway, consent, provider key management and rate limits (M06).
- Forecasting: deferred until sufficient historical data and validation are available.
- Supabase authentication, RLS and cloud sync (M06).
