# Verification — M02

- ZIP integrity and manifest JSON are checked after packaging.
- `npm install` timed out in this environment. Consequently `npm test` and `npm run build` could not be completed. Runtime verification remains pending.
- Global TypeScript compiler was invoked, but dependencies (`react`, `dexie`, `lucide-react`, and type packages) are not installed, so full project type-check is not possible here.
- Parser limitations: varied WhatsApp formats; one candidate per message when a single unit is recognized; largest amount heuristic; date falls back to WhatsApp timestamp; unresolved unit/date remains review-required.
- Duplicate/conflict hints are advisory and require user resolution.
