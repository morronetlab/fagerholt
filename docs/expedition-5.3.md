# Lekseeventyret 5.3 – dynamiske AI-eventyrverdener
- 5.3.1 No fixed-world constraint in text/image prompts; old worlds are local fallback. The existing world ID remains an internal compatibility identifier and is not used for AI effect selection.
- 5.3.2 Same weekly text request includes a required versioned visual object: 1–3 distinct effects, mood, two hex colors and 3 bounded route points. Stored with the existing JSONB story; no SQL migration.
- 5.3.3 18 composable CSS effect primitives, maximum 10 particles in total. No AI-generated CSS, markup or code. Legacy AI stories use a neutral visual preset without rewriting data; missing images retain local fallback.
- 5.3.4 Palette and mood also inform image generation from the approved story. Existing static paths and discoveries are hidden over loaded AI art.
- 5.3.5 Avatar interpolates the validated route in percentage coordinates; no depth-map/landmark detection, no pixel-perfect alignment guarantee.
- 5.3.6 Confirmed progress changes atmosphere intensity and triggers chapter reveal; existing XP, task identities and rewards are untouched.
- 5.3.7 Seasonal context is supplied to AI as creative inspiration, not a fixed world cycle or actual school-holiday claim.
- 5.3.8 Reduced motion, hidden dialog/visibility handling, bounded CSS effects, PWA v70, offline fixtures and regression tests. Actual AI generation and physical-device review remain to be verified after CI.
No new paid calls, no regeneration of week 51, no data migration or production changes. Existing cost/attempt guards remain intact; slightly longer text output may increase token cost.
