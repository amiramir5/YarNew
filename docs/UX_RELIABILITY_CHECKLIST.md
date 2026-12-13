# UX and reliability work

Requested December 2026. Finish and verify before pushing.

- [x] Global AI routing across configured providers; consistent tests; custom endpoint handling; compact settings.
- [x] Home companion shows total daily study; larger artwork; avatars follow app surfaces and consistent icons.
- [x] Animated light/system/dark control; accessible custom accent picker.
- [x] Achievement trail with study milestones and persistent reward badges.
- [x] Editable weekly planner inspired by supplied seven-day/seven-part PDF; print and report.
- [x] Calendar long-press day-off for arbitrary dates; paper-style grid.
- [x] Chapter/grade overview with honest partial progress; coach sees remaining work.
- [x] Correct date-scoped wake time and once-daily wake prompt; approximate start inferred from saved sessions.
- [x] Rich note editing without exposing storage markers.
- [x] Monthly exam average/minimum/maximum charts across all subjects or a selected subject; simulation timer ring.
- [x] Pointer chart outline rule while retaining keyboard focus styling.
- [x] Partner avatar in realtime/cache and animated daily competition without obscuring stats.
- [x] Coach context, persistent memory, quick-question navigation, accessible loading.
- [x] Compact goals/settings; infrastructure credentials behind closed advanced settings.
- [x] Printable report/export; account-password verification required for destructive privacy controls.
- [x] Subtle Poofy depth/motion polish with reduced-motion support.
- [x] Focused tests, full tests, lint, build, schema and browser checks.

PDF text was extracted using installed pypdf. Source artwork and user data must be preserved.

## Verification and limits

- Final automated run: 133 tests passed, zero failed; TypeScript, production build and schema checks passed. Production build retains the existing large-chunk warning.
- Browser checks: 375px Home layout without document overflow; seven-day sheet with 49 editable cells; rich-note selection/underline with no visible storage markers; settings, achievement room and printable report rendering. Temporary note text was not saved.
- Actual provider accounts, quotas, CORS behavior of a user's custom endpoint, password authentication and two-account realtime delivery were not exercised with personal credentials.
- A short model probe measures response latency, not answer quality, pricing or guaranteed free access. Global routing falls back among configured candidates; no subscription or purchase is performed.
- Partner avatars travel through realtime and local cache. Before the first heartbeat, a fresh client may show a default avatar because the existing database row does not store the avatar.
- Study start is estimated from saved session end time minus duration; pauses can make that estimate inaccurate. Chapter position is not a mastery score.
- Rewards are persistent study badges, not an inventory of new character artwork. Existing daily sprites remain independent of rewards.
- Print styles and controls were checked; a physical printer or exported PDF file was not tested. Curriculum source limitations from STUDY_WORKFLOW_SOURCES.md remain applicable.
