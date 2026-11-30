# Quiz missions and finale
Separate PR based on merged 3.4 (#199). No production database mutation.
- Bonus completion is evidence of a submitted attempt at each source-derived question, not a secure examination or proof of human performance. Incorrect attempts are accepted; no raw answers are persisted by the app or SQL.
- Reward identity and week are determined by the existing verified child-device context; fixed bonus keys and profile lock prevent duplicate credit and races with ordinary XP. Ordinary wardrobe thresholds ignore quiz/finale events.
- Friday through Sunday finale remains accessible even when family dashboard switches to the upcoming week. The previous visible week summary uses earned ledger missions, not an invented total.
- Demo uses copied snapshot and memory only. Ordinary local quiz remains available without companion and does not claim bonus.
- Apply SQL candidate through Supabase migration tool only after isolated DB validation; register version before production release. Verify actual browser flow and permissions before merge.
