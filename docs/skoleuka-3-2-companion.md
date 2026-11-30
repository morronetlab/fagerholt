# Skoleuka 3.2 – persistent companion
The SQL in supabase/companion_progress_v1.sql is a reviewed-migration candidate, not an applied migration. Apply it using the Supabase migration tool (name child_companion_progress_v1), then record the generated version in supabase/migrations before release. No production migration in this PR. Test on an isolated database first.
- RLS enabled; no direct anon/authenticated access. Existing guardian RLS authorizes preview read, child-device API authorizes mutation, SQL checks device again.
- Ledger unique by child, school week, kind and task fingerprint. Only confirmed existing rows intersected with server-fetched scoped source plan earn 5 or 2 XP; no client-supplied points. Profile row lock serializes devices. Undo retains XP. Level = 1 + floor(XP/50).
- Existing three cosmetics: scarf, leaf (3 rewarded missions in one week), star (6). Legacy first-device cosmetic migration is intentionally allowed, never legacy XP. No historical backfill beyond current/upcoming plan. More figures and quiz/finale rewards deferred.
- Reconcile at child load and after confirmed checklist updates. Guardian-only edits become reward eligible on next child refresh. Demo snapshot is read-only and in-memory.
- Until migration exists, legacy local MVP works; no permanent XP. Validate RPC on isolated DB with two devices, concurrent replay, revoked session, locked accessories, guardian isolation and deletion cascade before production.

CI also executes the SQL candidate against PostgreSQL 17 with synthetic base tables and tests grants, replay on another device, scoped awards, undo, revoked/cross-child access and deletion. This does not replace a Supabase deployment smoke test.
