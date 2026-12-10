# Skoleuka QA 3.0 — coordinated acceptance

Status 2026-12-10. Production was serving merge ed043e70e375bec2ec7ddb2985c85b9a78d50b85 (PR #304), Netlify deploy 6b1a6e372e7b90c696739a23; existing main smoke and CI passed. This is not authenticated physical-device acceptance.

## QA1 — production acceptance
- Existing public deployment/PDF smoke passes on main. This PR extends the smoke to verify the actual guardian and child entrypoint styles/modules, no credential use, anonymous scan access denial and no-store. Routine smoke uses statusOnly=1 to avoid dispatching paid interpretation. Source audit may still download public PDFs. No new paid run.
- Run `node scripts/qa-live-browser.mjs` locally with installed Chromium and a dedicated synthetic production test family. Operator signs in using ordinary OTP. Read-only visual/navigation assertions; no screenshots, credentials, cookies or private data persisted. Production OTP and physical QR install are manual, not simulated by this script. Do not use real family data or admin impersonation.
- Manually test image and PDF upload, automatic publish vs uncertain review, school PDF precedence, corrections, guardian/child views, calendar, assistant, homework and XP. Test two independent devices, retry, revocation and week change. Use only test data and delete it afterwards. No actual production test family session was executed in this delivery.

## QA2 — device matrix
- Guardian actual SPA with synthetic local family and mocked public sources: 320, 390, 768, 1280 px; overview, calendar, activities, child plan. Child app with mocked QR session at same widths: home, week, learning, quiz. Geometry check, console errors and CI screenshots on Chromium; child checks also run in Firefox/WebKit. Artifacts are synthetic, seven-day retention, for visual review rather than a pixel-diff baseline. Require review before approving visual regressions. Physical iOS/iPadOS/Android, installed PWA, speech and animation remain manual.
- Original QA issue #178 and #181 remain open until physical and accessibility reviews are documented.

## QA3 — CSS
- Targeted consolidation of duplicate Nordic card ellipsis geometry: landing-first-time.css owns this component; shared action system only styles non-Nordic fallback. Preserve CSS load order and cache-busting; do not delete unrelated historical overrides in one release.
- Screenshots and responsive tests establish review evidence. Full visual baseline and wider consolidation of overlapping styles are deferred; keep #182 open. New visual changes should have a single owner, scoped selectors and geometry tests at multiple widths.

## QA4 — progression
- Production SQL audit initially found 0 of 3 progression triggers and 0 XP/ledger mismatches (4 profiles). PR #290's previously tested migration had not been applied. Applied existing exact companion_progress_preservation_v1.sql, then verified 3 of 3 triggers, 0 mismatches, 6 RLS-protected audited tables and service-only sync RPC. No existing profiles or ledger rows rewritten.
- Two further existing tested migrations were absent: child_room_layout_v2 and family_homework_schedule_v1. Applied after checking the composite child/family key, membership helper and service grants. These are additive empty tables; no room objects or progress rewritten. Verify RLS, service-only layout RPC, anonymous schedule denial and four guardian schedule policies. Real room layout saving and shared scheduling still require acceptance.
- `scripts/qa-progress-audit.sql` repeatable read-only aggregate audit. Acceptance requires zero ledger mismatches, 3 triggers, six protected tables, anon/auth EXECUTE false and service EXECUTE true. Existing disposable PostgreSQL tests cover replay, week rollover and attempted decrease; browser tests cover synchronization. Actual test-family cross-device XP behavior and guardian-side delayed reconciliation remain outstanding; keep #179 open.

## QA5 — operational quality
- Initial sample 10:18:15–10:30 Oslo: 215 edge requests, 112 HTTP 200, 99 HTTP 304, 2 HTTP 404, 1 HTTP 301, 1 HTTP 401, no 5xx. The two 404s were practical-priority; code intentionally returns unavailable if cached source is absent/mismatched. Exact cause not established. Short sample, not an SLA.
- Asset smoke records response-header timing and decoded size per entrypoint; slow asset warning >2500 ms (not LCP). Does not measure real end-user LCP, total AI spend or all nested imports. Routine production smoke now avoids new AI jobs; deeper cost and performance profiling remains separate.
- Existing QA issue #180 remains open until actual live acceptance and revised smoke are verified. Keep #177 until full cross-browser review; do not close unrelated backlog or draft PR #260.

Release: PR CI must pass; deploy main, verify expected build, run enhanced public smoke, then document manual acceptance. Do not label physical devices or actual authenticated E2E as passed until completed.