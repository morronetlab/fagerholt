# AI interpretation 6.0.1–6.0.5
Experimental offline developer tooling, based on main after #284. The 5.0 standalone rules engine is not a dependency and no production function, Netlify configuration, database or cache is modified.

## Pipeline
6.0.1 original PDF via temporary OpenAI Files API upload plus existing 5.0 geometry. The model maps sections, pages, scope and unclear regions. 6.0.2 four specialist extraction requests, each reads the entire original independently of the map and returns typed facts and page/category coverage. Direct mode provides a competing single-request extractor. 6.0.3 local source ID, quote, geometry, date/time, scope and requirement validation, quarantine, conservative same-source deduplication. Regional text anchoring is NOT semantic truth. Visual-only readings remain flagged for review; unconfirmed source IDs are not accepted. 6.0.4 fresh independent model request with original PDF and candidate, no structure map or previous verdict, checks all pages/categories including omissions. Independence is procedural, not a guarantee of statistically independent errors. 6.0.5 at most one partition reinterpretation by default (configurable 0–2); preserve unchallenged occurrences and evidence, run a fresh review, reject regression/new issues. Never auto-publish. Local checks still need expansion, e.g. day/group semantic binding and actual image-only evidence confirmation.

The experimental model defaults to gpt-4.1, legacy to gpt-4.1-mini; configurable, not a claim about current model availability or optimality. Same model for extraction/review is allowed; a separately configured review model can be evaluated. Strict schemas are locally validated; live API compatibility and quality require actual testing. No secret in source. Temporary upload cleanup is attempted in finally; cleanup failures are reported in successful runs. store:false does not imply zero provider retention.

## Offline CI
```sh
node --test tests/quality-v60-engine.test.mjs
```
Mocked model responses exercise extraction, invalid evidence, completeness, independent review, repair acceptance/rejection and cleanup. The existing geometry benchmark runs on seven original PDFs. Offline CI never calls OpenAI and cannot prove AI interpretation quality.

## Paid comparative benchmark
The original 30 diagnostic sample from run 47828880224 is fixed by URL, page count and SHA-256 in tests/quality/v60-random30-sources.json. This is now a known diagnostic corpus, not a fresh final holdout. If a source changes, fail instead of replacing it.

A = fresh run of current main production interpreter, cached-evidence normalization and quality gate, no production cache/API. B = frozen 5.0 unified code from #285. C = direct AI extraction plus independent review. D = 6.0 specialized extraction/review/limited reinterpretation. Each output is projected into a common fact format and judged by a fresh, blinded original-PDF review using the same rubric and configured model. No engine identity in the judge prompt. Model verdicts are diagnostic, not ground truth. Legacy projection and new fact schema can differ in granularity; candidate count is not a quality metric. Use only common completed cases for pairwise comparison. Human adjudication is required for true precision/recall and release approval.

```sh
npm ci
python -m pip install -r scripts/quality-v50-requirements.txt
git worktree add --detach /tmp/skoleuka-rules-50 23e4eee28a0c3ff79e983108ddfbe4965c7a466b
# Configure V60_BENCHMARK_API_KEY securely in the environment, never in git.
node scripts/quality-v60-benchmark.mjs --live --cases 1 --rules-dir /tmp/skoleuka-rules-50 --max-calls 20
```
Optional --dataset w50, --start, --pdf-dir, --engines A,C,D, --max-repairs 0–2. Configure V60_MODEL, V60_REVIEW_MODEL, V60_JUDGE_MODEL and V60_LEGACY_MODEL to compare chosen models. The default full A/B/C/D run budgets at most 17 response requests per document (including up to one repair and four independent benchmark judge requests); 30 documents require explicit --cases 30 --max-calls 510. This is a call cap, not a monetary cap. Use one-document pilot first and examine token counts before increasing budget. No real API calls run automatically in PR CI; no live benchmark results claimed. The runner saves aggregate redacted JSON incrementally, with model calls, token usage, timing and diagnostic issue counts. Original content is not committed or uploaded as a CI artifact.

## Before rollout
Pilot with authorized benchmark key, adjudicate diagnostic corpus independently, compare models, test fresh holdout of at least 30 unseen plans, validate production adapter, shadow test and rollback. No production activation in this PR.
