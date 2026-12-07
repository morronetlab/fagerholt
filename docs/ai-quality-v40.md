# Source engine 4.0 (experimental)
The 3.4 baseline is preserved. Source catalogue IDs bind exact original bytes, physical rows and extracted facts. The catalogue does not certify semantic truth. Homework, events and packing are supported; vocabulary, notices, attendance and learning goals still require legacy review. Existing plan links are exact and ambiguity remains unresolved. Reviewer IDs are resolved server-side; no model-authored replacement text is accepted. Existing deterministic scope and repair checks remain in force. No production route, storage mutation, cache invalidation or progress migration is introduced.
## Release gate
- Validate exact PDF hashes and page counts for all seven W50 originals.
- Run same-candidate legacy vs source-ID reviews with a fixed model, report actual content changes and independent second review. AI counts are not accuracy.
- Complete human visual reference facts for all seven PDFs (tests/quality/w50-golden-review.json); measure confirmed omissions, wrong days/groups and introduced errors. Empty goldens cannot pass.
- Require all CI/browser checks, no new errors, and at least 80% reduction of confirmed errors. Keep partial warnings and manual approval.
- Only after these gates design production integration and controlled rollout; no production merge by this PR alone.
