# 5.0.3 – Specialized homework extraction (offline candidate engine)
Stacked on PR #281; no production, cache, API, Netlify or user-progress changes. Uses PDF geometry and explicit Norwegian/English task/deadline cues, without calling AI or reading goldens during extraction. The independent benchmark loads the golden corpus only after extraction. The module is experimental and not connected to the deployed parser.
- Subject/task/deadline tables: use the deadline column, including Wednesday → Onsdag and blank deadlines.
- Weekday homework columns and explicit homework blocks: use physical cell boundaries; retain multi-step instructions. Weekly and self-selected-day instructions override inherited weekday placement.
- Detect repeated days, explicit must/can tasks, reading duration, folder submission day. Separate obvious equipment/event instructions from homework.
- Aligned subject/action blocks behind raster headings are candidate-only, flagged for visual review. Explicit group mentions are deferred, not broadcast. Full visual section recognition and group ownership are not yet implemented. Text-only pages with no recognized homework section remain pending; absence is not established. No OCR or AI visual interpreter yet.
- Candidate source ID is bound to exact PDF hash, page, region and extracted text; region may encompass a whole cell, not an exact quote box. No model-authored text or automatic publication.
## Local original-PDF run
The seven original files from the reference corpus produced candidate counts 3 (Fagerholt 7), 4 (Justvik 6), 5 (Nygård 5), 4 (Nygård 6), 2 (Sjøstrand 2), 6 (Sjøstrand 5A), 4 (Wilds Minne 3): total 28, matching the reference count. Count equality is NOT proof of complete or correct assignments. Source texts and scopes still need independent comparison and human approval. The module uses heuristics tuned on these same documents, not held-out validation.
## Run independently
```sh
python -m pip install -r scripts/quality-v50-requirements.txt
python -m unittest discover -s scripts -p test_quality_v503.py -v
python scripts/quality_v50_homework_benchmark.py --pdf-dir /path/to/original-pdfs
```
Omit --pdf-dir to retrieve the fixed official hash-pinned manifest originals. The new GitHub Actions workflow publishes aggregate counts, reference IDs and candidate indices, without raw PDF content. Exact normalized quote linkage and scope fields are reported separately from containment/ambiguous/manual review. These are diagnostic metrics, not semantic accuracy or proof of zero omissions. A human-approved corpus, semantic equivalence review, held-out PDFs, full group handling and production integration are still required before rollout.
