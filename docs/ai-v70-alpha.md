# AI 7.0 Alpha (C2)

Isolated experiment based on C from the frozen 6.0.6 benchmark, not a production parser. Do not merge to main or enable in production.

## 7.0.1 Stability
- Required page/category matrices for extraction and internal review. Blank reasoning is uncertainty.
- Unique exact normalized source-line recovery for invalid references; ambiguous or unsupported evidence remains quarantined. Review errors preserve the candidate but prevent approval.
- One transient response retry per document, bounded by the total response budget. No retries for invalid credentials, schema errors or non-transient HTTP errors. Upload errors remain explicit failures.
- Structured diagnostic codes for review failures, invalid references, quarantines and repair outcomes. Report contains aggregate counts, not raw document facts.

## 7.0.2 Model and context experiment
Six frozen PDFs: Mosby 7, Dvergsnes 5 (suspicious B approval), Mosby 3, Slettheia 1, Finsland 5, Dvergsnes 1 (four C failure cases).
Four variants: GPT-4.1 full context, GPT-5.4 mini full context, GPT-5.4 mini compact, GPT-5.4 compact. Same GPT-5.4 mini internal reviewer and GPT-4.1 blinded external judge. Compact context removes redundant block entries, but retains original PDF and full local evidence catalogue.
Max 5 internal requests including one transient retry and 1 external judge per case: 144 requests total. Paid comparison only on opening the specific internal PR after offline tests pass. Dedicated benchmark credential; no production credential, cache, DB, or endpoint. Alias availability and actual cost must be verified from results; token-based estimated cost is not invoice cost.
This is a diagnostic sample, not a human-adjudicated accuracy study. Model selection remains provisional until human-reviewed reference cases and independent unseen PDFs verify the choice.

## 7.0.3 Fact-level repair
One optional repair round (up to six reviewed issues), add or replace only, no delete-only patch. Requires regionally verified source and matching issue category/page/quote. Unchallenged content preserved; proposed facts must survive local validation. Fresh independent review must improve severity with no new issue or regressive check; otherwise retain original. Uncertainty or invalid references are never treated as approval.
No publication flag is ever true.

## Next gate
Check offline CI and compare all variants on common completed documents. Audit suspicious approvals and critical fields manually. Do not claim 95%/98% accuracy from judge results alone. Beta must implement production adapter, compatible PDF layout, versioned isolated cache, task identity/progress preservation, rollback and shadow deployment.
