# D5.1–D5.4 Nordic Play guardian dashboard

- Sticky shared three-tab navigation moved to the header; existing navigation state and handlers preserved. Signed-in guardian account uses labelled profile icon; guest/legacy account stays a text login button. Legacy route navigation retained.
- Unified compact overview: actual school-week date, homework progress and existing school weather in one card. On mobile title spans two columns; weather/progress side by side. No duplicated progress control. Calendar/activities skip the hero.
- Dynamic greeting depends on target school week and verified loaded progress, including Friday cutoff; never claims all complete while profiles are still loading. Successful sync hidden on overview and exposed in account dialog; errors/loading/local state remain visible.
- DM Sans local font and cream/white surfaces scoped to guardian dashboard. Existing weather, homework, account, child profiles, sync and calendar logic retained. No database or API changes.
- Review desktop, iPad and mobile; check 320px no overflow, modal triggers, sticky nav, account accessible name, calendar transitions. D5.5 detailed calendar/activity design and D5.6 physical-device testing remain separate.
