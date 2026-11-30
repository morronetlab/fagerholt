# Quiz missions and finale
Separate PR based on merged 3.4 (#199). Migration `20261130102351_child_companion_bonus_v1` applied 2026-11-30 after all CI and Netlify checks passed. Catalog grants and rollback-only smoke test passed (quiz awards, replay, reconciliation and early finale rejection). Positive Friday–Sunday award path still needs a date-appropriate smoke test.
- Bonus completion is evidence of a submitted attempt at each source-derived question, not a secure examination or proof of human performance. Incorrect attempts are accepted; no raw answers are persisted by the app or SQL.
- Reward identity and week are determined by the existing verified child-device context; fixed bonus keys and profile lock prevent duplicate credit and races with ordinary XP. Ordinary wardrobe thresholds ignore quiz/finale events.
- Friday through Sunday finale remains accessible even when family dashboard switches to the upcoming week. The previous visible week summary uses earned ledger missions, not an invented total.
- Demo uses copied snapshot and memory only. Ordinary local quiz remains available without companion and does not claim bonus.
- SQL migration registered in Supabase and versioned in the repository. No test data retained. Verify actual browser flow and permissions before merge.
