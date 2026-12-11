# Lekseeventyret 5.0 — Ukens ekspedisjon

First implementation: E1/E2, foundation of E3/E4 and E6. Replaces the five weekday destinations with 2–5 milestones derived from actual verified missions (start plus completion thresholds); no stops on empty weeks. Existing scoped checklist identity, XP, server ledger, room rewards and finale eligibility are unchanged. Milestones are cosmetic and can move back if a checklist is unchecked; earned XP is not removed. The final milestone is not a new reward or unlock of the existing Friday chest.

All homework and packing missions are available in stable groups, with source weekday or no assigned deadline. Planned homework panel remains distinct. No new due dates, network calls, storage schema or AI spend. The eight worlds rotate by ISO week and have different local SVG scenes, icons, destinations and short story intros; all devices see the same theme. Holiday requires all five plan days marked closed; empty known weeks use rest mode, unknown plans show waiting. Existing vocabulary activities remain voluntary and follow existing reward rules.

Next: deeper art/animation, seasonal narratives, special holiday experiences, feedback and child usability review. CI, deployed PWA update, guardian preview, live OTP/QR and actual device validation required before release. No DB migration.

## E5–E7 — living worlds and reward acceptance

E5: Existing chosen avatar and evolution level appear in the landscape; confirmed progress moves the traveller along the route. Eight world-specific sets of discoveries appear at 25/50/75%; all completed at 100%. Motion is finite, follows both app motion settings and reduced-motion, and is enabled only with the adventure dialog open on the map. A same-child/week/mission-set snapshot prevents pending, failed, initial and unrelated updates from celebrating. No added XP or persistence. Rechecking can re-open a cosmetic stop but cannot mint reward XP.

E6: School-free week can be verified from exact school/year/week municipal live/snapshot dates even without a published plan. All five weekdays must be confirmed closed. Explicit tasks are still preserved; empty partial plans show waiting. Rest/holiday/complete/waiting have optional home exploration and real word practice if available; no synthetic homework, deadlines, or extra reward requirements. The previous-week finale remains accessible if eligible.

E7: Finale UI gates on confirmed checklist progress, existing server Friday availability, current/prior week scope, claim status and busy flags. It does not create a new reward or auto-claim anything. XP replay, real checklist writes, room and quiz tests are retained. Added tests for pending/failed writes, source-scoped holidays, progress across two mocked devices, single XP issuance and reduced motion. PWA cache v67 includes only explicit public expedition asset query versions; no session/API caching. The existing database and authorization contract are unchanged.

Further visual polish (custom seasonal narratives/illustrations) and real physical-device acceptance remain separate. New CI must pass before merge; no deployment or actual child data changed.
