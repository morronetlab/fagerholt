# 5.0.6 + 5.0.7 — unified offline candidate engine
The existing production parser is untouched. This is a Python developer tool, not a production-compatible plan or an alternative runtime endpoint.
## Pipeline
Hash-pinned PDF -> geometric layout -> homework, activities, packing and other extractors -> unified candidate IDs, scope validation, regional quote diagnostics, exact same-source deduplication, cross-category source links and conflict review. All inputs must be accounted for as retained, merged or quarantined. Separate practical events, timetable cells, packing instructions and explanatory notices remain separate if they serve different purposes; no blind text-only cross-category deletion.
Source status: region_text = normalized quote found in overlapping source lines; page_text_only = flattened page containment; geometry_only = known layout ID but unconfirmed quote; unverified = no such anchor. Even region_text does not prove correct meaning or group/day scope. Homework hash-derived IDs use regional text. This first checker does not independently validate every secondary evidence reference.
Invalid dates, week scope, time formats, blank pages, out-of-bounds regions, contradictory self-selected day requirements and missing attendance scope are quarantined. Conflicting valid instructions are kept and flagged. Coverage is not assumed complete.
## AI fallback
Page-based review proposals only: at most four pages/calls per PDF, a proposed 2,000 output token limit per call, deferred issue IDs remain visible. Blocked records and missing-section questions require review. No model client or automatic correction is implemented here. The budget is a proposal contract, not an enforced API spending limit. No automatic publication, no production writes.
## Independent benchmark
```sh
python -m pip install -r scripts/quality-v50-requirements.txt
python -m unittest discover -s scripts -p 'test_quality_v50*.py' -v
python scripts/quality_v50_unified_benchmark.py --check-regression
```
Use --pdf-dir for local exact source files; --manifest and --reference accept compatible external single-week corpora. The default W50 gate is diagnostic and compares against previously measured separate-module totals (292 references, 249 exact, 0 unlinked, <=4 extras, <=1 linked record with field differences). It uses the existing comparators, including exact normalized source quote for homework versus exact text for other categories. The unified run must report candidate accounting and keep all review issues available. No semantic accuracy claim. Reports are independent of Netlify and contain reference IDs, counts, coordinates, scope diagnostics and review routing, not original PDF text. CI failure is not permission to relax criteria.
## 5.0.8 release prerequisites
Independent human review of W50, a separate held-out corpus (target >=30 originals across formats and grades), semantic adjudication of partial matches and extra candidates, baseline production comparison, actual bounded visual AI review where necessary, and production-compatible schema integration with explicit release/rollback controls. Do not activate this engine before those steps. External manifest support is not a claim that held-out testing has occurred.
