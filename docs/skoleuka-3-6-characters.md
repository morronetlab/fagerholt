# Skoleuka 3.6
Four free cosmetic figures: Birk, Luna, Flamme and Pixel. Theme follows figure (no independent theme selection in this PR). The shared quest map and reward rules stay unchanged. The figure RPC changes only figure and updated_at, with a server-verified child device and service-only execute. The existing profile row lock serializes it with XP updates. Existing Birk remains default. Demo uses memory only. Apply the candidate SQL only after 3.5 is merged and migrated and all tests are green. Test two-device restore and guardian preview manually before production.

Migration `20261130110707_child_companion_characters_v1` was applied and verified on 2026-11-30, then registered here without changing the applied SQL.
