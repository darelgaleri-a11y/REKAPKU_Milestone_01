# Milestone 06 — Optional Cloud AI Gateway

## Implemented scope
- Supabase Auth email/password sign-in and sign-out from the AI Analysis page.
- Organization-level Cloud AI consent managed only by active owner/admin profiles. Migration adds self-read access for the signed-in profile without granting profile self-updates.
- Explicit disclosure of the exact aggregate fields sent to the external AI provider.
- Consent is disabled by default and can be revoked by an owner/admin.
- Data minimizer removes unit names and sends neutral labels; raw WhatsApp text, sender names, phone numbers, transaction descriptions, and attachments are never sent.
- Supabase Edge Function `ai-analysis` authenticates the caller, checks active profile and server-side consent, validates a strict metrics schema, and checks snapshot consistency.
- Provider key and model configuration stay in Edge Function secrets. No provider key is bundled in the frontend.
- AI output uses a strict JSON schema and is rejected if it contains numeric claims. Numeric evidence remains sourced from the deterministic local analytics engine.
- No SQL, filesystem, tool execution, or transaction mutation capability is exposed to the model.
- Server-side analysis run and insight history are stored with model name, prompt version, dataset hash, and consent policy version.
- Per-user rolling 24-hour limit: 20 requests, reserved atomically before provider invocation. Failed provider attempts also consume a reservation to prevent repeated abuse. Gateway additionally rejects payloads above 64 KB, enforces report-read roles, and applies a 25-second provider timeout.
- Cloud insight feedback is written through a restricted SQL function.
- Local analytics and offline insight generation remain available without login, consent, network, or provider credentials.

## Deployment prerequisites
1. Apply the initial PostgreSQL schema in `docs/design-reference/schema_postgres.sql`.
2. Apply `docs/design-reference/002_ai_analysis.sql` (or the matching design migration).
3. Apply `supabase/migrations/003_cloud_ai_gateway.sql`.
4. Create active Supabase Auth users and corresponding `profiles` rows. The profile must point to an existing organization; only `owner`/`admin` can enable/revoke consent.
5. Configure frontend `.env.local` from `.env.example`.
6. Deploy the Edge Function:
   ```bash
   supabase functions deploy ai-analysis
   ```
7. Set server secrets:
   ```bash
   supabase secrets set OPENAI_API_KEY=...
   supabase secrets set OPENAI_MODEL=...
   supabase secrets set APP_ORIGIN=https://your-app.example
   ```
   Supabase provides `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. Never put service-role or provider keys in Vite environment variables.
8. Enable the `ai-analysis` function JWT verification setting and deploy over HTTPS.

## Data sent to provider
- Start/end dates and whether a unit filter is selected.
- Current/comparison income and expense aggregates.
- Daily aggregate totals and counts.
- Per-unit aggregate values with neutral labels (`Unit 1`, `Unit 2`, etc.).
- Explicit coverage counters and data-quality counters.
- Dataset hash.

Not sent:
- Raw WhatsApp text, phone numbers, sender labels, source-message content, transaction descriptions, attachments, real unit names, or individual transaction rows.

## Important boundaries
- Cloud AI is optional and disabled by default.
- Gateway schema validation verifies payload shape and arithmetic consistency, not the truth of client-side source records. Cloud sync and server-authoritative ledger validation belong to the later sync milestone.
- Cloud explanations are qualitative only. Any number, currency amount, or percentage in generated text is rejected; displayed numbers continue to come from local deterministic metrics.
- The gateway cannot write or edit the local ledger. Server history is analysis-only.
- Local browser session storage is managed by Supabase JS in the browser. Protect the device with a screen lock and sign out on shared devices.
- The provider adapter currently targets the OpenAI Chat Completions API. `OPENAI_MODEL` selects the configured model. Provider replacement is a separate adapter change.
- This milestone does not implement PostgreSQL ledger sync, multi-device conflict resolution, user invitation/provisioning UI, or full role management. M06 is the Cloud AI/authentication foundation, not yet the multi-device sync milestone.

## Verification
- Static schema and payload contract tests are included in `src/features/ai-analysis/cloudSchema.test.ts`.
- Edge Function requires deployment to a Supabase staging project for end-to-end verification.
- Run `npm install`, `npm test`, and `npm run build` locally before production deployment.
