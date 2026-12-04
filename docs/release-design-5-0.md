# Skoleuka – consolidated release candidate: Design 5.0

- #261: full current D1–D3 implementation including modal polish, brand assets, registration and removal of obsolete public entry paths.
- #238: port packing audit observations and drift UI onto current main without replacing newer P7/P8 packing logic. The earlier screenshot reproduction remains a screenshot-only regression, not original-PDF evidence. Original source verification remains outstanding.
- #260: include audition profiles, preview-only generator and tests. Existing B2.9.1 fixes already merged in #259; do not restore old CSS, browser tests or service-worker cache. Audio generation remains guarded by designated audition branch; no new runtime voices, no actual production TTS integration or generated audio committed. Review samples in #260 before enabling any runtime changes.

Keep original PRs open until this candidate passes CI, Netlify and review. Do not merge if unresolved tests. Known live PDF gate Nygård grade 4 requires investigation, not suppression. No database migrations. Verify landing, signup, QR access, child app and packing audit on release preview before production.
