# AI 7.0 Alpha 2 – adaptive C2

## 7.0.3.1 – forensic baseline
Alpha 1: 18 attempted repair rounds, 0 accepted; 14 patch_not_safe and 4 review_regression_or_no_improvement. No raw rejected patch payloads or reason-level local rejection data were retained, so the precise per-document causes cannot be reconstructed. Code inspection identified these mechanisms:
- A single rejected patch discarded all other proposed patches, even valid ones.
- Empty patch lists and unsupported/missing references were conflated.
- Exact normalized quote strings were used as issue identity across independent reviews, so a changed wording could appear to be a new issue.
- Recovery was limited to single unique lines on the same page and no repair path existed for quarantined facts.
- The same (often mini) model was asked to repair its difficult mistakes; long generated IDs increased the chance of erroneous review references.
These are code-level explanations and hypotheses, not proof that each caused a particular previous rejection.

## 7.0.3.2–7.0.3.4
Primary GPT-5.4 mini with full original PDF and full local layout. Mandatory matrices remain unchanged. Reviewer gets short candidate aliases, local diagnostics and quarantined entries. Unique same-page literal windows of up to three contiguous lines and valid source IDs can recover references, with ambiguous evidence still quarantined. GPT-5.4 is used for one optional advanced repair round (up to six source-backed targets; critical categories first); individually accept safe add/replace/recover proposals locally and report exact rejection reasons. No unrestricted re-interpretation, delete-only patch, cross-page source relocation or production publication. Final review must independently improve the targeted cells or local diagnostics, reduce net severity, and introduce no new/increased issue type, invalid reference, missing coverage or regression of previously good checks. If no source-backed target exists, retain the candidate as unapproved rather than blindly escalating. Retain original candidate when fresh review rejects the patch. Max 5 internal requests including one transient retry; external blind evaluator adds one.

## 7.0.3.5 – test and reference gate
Two variants on the same six frozen Alpha documents: mini with no repair versus mini + GPT-5.4 adaptive repair. Max 72 total response calls, same independent judge as Alpha 1. Comparing separately sampled model calls is not a paired causal ablation; compare per-document and inspect variance. Report cost, accepted/rejected repairs, reason counts, escalation, quality and quarantine. Offline test gate must pass before one paid run on opening the PR; no automatic paid reruns on synchronization.

The human-reference template is tests/quality/v70-alpha2-reference.json. It is intentionally pending; source PDFs were not accessible in the assistant's review environment. A human reviewer must inspect each original visually, confirm hash, annotate each atomic fact with source quote/page and relevant semantics, mark all 12 categories per page, and record explicit review status. Run node scripts/quality-v70-reference-gate.mjs --require-verified to prevent claiming completed reference until all six cases are signed off. This verifies metadata/completeness, not correctness of human annotations. AI scores remain diagnostic and not a real accuracy measure. No claim of 95%/98% accuracy or production readiness. A full reference scoring and unseen-set evaluation remain prerequisites for Beta.

All changes isolated from main/production; no Supabase, caches, deployment or user progress writes.
