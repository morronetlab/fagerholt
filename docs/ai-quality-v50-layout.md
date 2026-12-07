# 5.0.2 / 5.0.7 foundation — offline document layout and reference checks
The production parser, Netlify configuration, API routes, cache, and user data remain unchanged. This is isolated Python developer tooling; PyMuPDF 1.26.7 is pinned separately, not bundled into production. Review its AGPL/commercial license before any integration into the deployed product.
## Run
```sh
python -m pip install -r scripts/quality-v50-requirements.txt
python -m unittest discover -s scripts -p test_quality_v50.py -v
node scripts/check-w50-golden.mjs --structure-only
python scripts/quality_v50_benchmark.py --pdf-dir /path/to/original-pdfs
```
Without --pdf-dir the runner fetches only hash-pinned official HTTPS PDFs from the manifest. It rejects mismatches and unexpected page counts. GitHub Actions produces a counts-and-IDs JSON artifact, independently of Netlify, with no model API calls or production writes.
## Standard document shape
schemaVersion, SHA-256, pages, top-left PDF-point boxes, word/line/block IDs, heading/deadline candidates, table cells with candidate spans, weekday header bands, A/B legend and page state (text/blank/visual_only). IDs are deterministic for the same bytes and extractor version. Geometry and section clues are hypotheses, not verified homework/event assignments. No OCR or semantic AI interpreter yet. A rendered all-white page with no text/image/drawing objects is blank; other textless pages require visual review. Current page coordinates assume unrotated pages for routing; rotated pages retain rotation metadata.
## Reference scoring
The layout report measures quote containment in a line, block, table cell or flattened page, versus not found. Containment is NOT semantic correctness, and normalized reference quotes can legitimately fail exact matching. Candidate engine outputs can be passed with --candidate-dir, one standardized JSON per school-grade, with sha256 and facts matching the reference fact schema (category, text, day, group plus relevant attributes). This first comparator recognizes exact normalized-text one-to-one matches, field differences, possible duplicates and review queues. It does not yet reconcile arbitrary paraphrases, split/merged tasks or timetable blocks. It never calls unmatched content a verified omission or hallucination. Compare timetable separately from practical content. Do not report accuracy or approve release until semantic reconciliation, held-out documents and independent human reference review are in place.
Optional --layout-dir writes private raw layout data locally; do not upload it publicly. CI uploads only aggregate results and fact IDs. Future specialized interpreters must use geometry IDs, preserve exact scope and report uncertainty. Future live AI benchmarks should use explicit budgets, opt-in credentials and a separate workflow, not deploy builds.
