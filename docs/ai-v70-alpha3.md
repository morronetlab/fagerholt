# AI 7.0 Alpha 3 — 7.0.3.6–7.0.3.10
Scope changed by user: five randomly selected frozen PDFs, not 100. No production integration, cache, Supabase or user-progress writes.

## 7.0.3.6 — reviewer
One registry for accepted f aliases and quarantined q aliases; schema enum constrains refs before local validation. Missing/uncertain issues may use empty refs; other issue types require targets. Positive review cells cannot override local quarantines or mapped source issues. Unknown IDs or malformed evidence block approval; review failure retains the candidate without approval.

## 7.0.3.7 — semantic validation
Full context and PDF. Explicit future/past events/notices/dayNotes may retain dates outside the current week only when direction and exact regionally verified day/month/year match. Other outside-week facts remain quarantined. Group-less attendance requires explicit all-pupil evidence and documented day/time. Prompts clarify parent actions, vocabulary, ordinary timetable vs special attendance, self-selected days and non-guessed scope. No broad relaxation or silent semantic inference. Changes isolated in new Alpha 3 validator.

## 7.0.3.8 — independent alternative
C2: GPT-5.4 mini direct, C3: GPT-5.4 direct, both with full context and GPT-5.4 mini independent reviewer. No element patching. C4 simulates selecting the pre-generated C3 only when C2 has critical uncertainty, critical quarantine/issue, unreliable review, or no facts. Independent C3 must be nonempty, review-valid, improve total severity without regressing critical coverage or metrics. Selection is made before external judge results; candidates are never merged. All remain experimental even if judged approved. Compare with frozen A implementation (GPT-4.1 mini); not a live call to production.

## 7.0.3.9 — sample
Seeded random draw without replacement from 30 hash-pinned week 50/2026 plans, excludes prior six Alpha cases. Seed 0xa36c87df (Alpha 2 head), selected indexes 1,13,29,6,14 (zero-based): Krossen 4, Vågsbygd 6, Mosby 5, Slettheia 2, Karuss 2. These are new to Alpha but not unseen globally. The sample is not representative of all Norwegian schools. No claim of generalized stability/accuracy from five documents.

## 7.0.3.10 — comparison and reference
One paid diagnostic run after offline tests. A up to 4 calls, C2 and C3 each 3 including same blind GPT-4.1 judge, maximum 10 per PDF / 50 total. C4 reuses paired candidates and judge results without paid duplicate extraction or judgment. Its simulated cost includes primary and advanced if escalated; actual billed estimate counts only A/C2/C3. Usage-derived cost is estimated. API rate limits, failed requests, and provider billing may affect final cost; cap is requests, not exact NOK. Paid job runs only on opening this internal PR, not on synchronize. No automatic paid retries.

Human reference file tests/quality/v70-alpha3-reference.json is pending: original PDFs could not be opened in the assistant web environment. Each case has source hash, page/category matrix and empty facts for independent human annotation. Run node scripts/quality-v70-alpha3-reference.mjs --require-verified before asserting human reference complete. The gate validates metadata/completeness, not truth. Do not fabricate reference facts or derive ground truth from engine/evaluator. Report diagnostic AI evaluation only; full accuracy scoring and source review remain outstanding. User can inspect PDFs using the sample's source links.

No merge to main, production deployment or release authorization.
