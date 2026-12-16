# Engineering audit — 2026-12-16

Starting point: `a404ded` on main. Local recovery branch: `checkpoint/engineering-audit-a404ded`. Home layout and quick links are unchanged. No production database operations, migrations, account mutations or provider requests were performed during the audit.

## Corrected defects

- Offline sync could implicitly read guest work from a signed-in account. Queues now remain scoped to their owner, including retries after an account change during an asynchronous request.
- Flush bookkeeping used record ID without collection identity, and timestamps alone could discard a newer edit made in the same millisecond. Collection plus ID and the actual payload revision now determine acknowledgement. Concurrent flushes for an account share one promise.
- Retrying parked work could replace newer pending edits or discard parked records after a failed storage write. Pending revisions take precedence and failed persistence preserves recoverable work.
- Late initial authentication and pair-status responses could overwrite a newer authentication event. Stale responses are discarded. Failed sign-out is reported; successful local sign-out retains the account's unsent queue.
- Timer finish could exceed a countdown target after suspension. Restore, ticking, pause and finish now use bounded elapsed-time calculations. Backward clock changes cannot subtract accrued time; visible progress cannot regress while the page stays open.
- Finishing a timer had no durable record identity. A persisted session ID survives pause, resume and reload, finish upserts by that ID, and startup detects a session already saved before an interrupted timer reset.
- Other tabs did not follow timer state transitions. Storage events now propagate run/pause/reset state. Account changes remount the application and the timer persistence effect refuses to write under a changed owner.
- A previous study day's live timer could inflate today's heartbeat totals. Its duration is now counted only for its own study day.
- Concurrent backups could collide under a frozen clock. Snapshot IDs are independent of the clock, writes are read back and checked, and asynchronous owner changes abort snapshot reuse/adoption/restore preparation.
- Leitner import could resurrect tombstones, duplicate history and let a later stale duplicate overwrite a newer revision. Merge preserves deletion, deduplicates events and updates its revision index. Card edits no longer push before local persistence succeeds. Malformed box numbers are normalized before grading.
- Gregorian parsing accepted impossible days, and Persian decimal input lost its decimal separator. Both are corrected.
- A microphone permission response arriving after unmount could leave a stream open. Pending starts are guarded and late streams are stopped; obsolete recognition/transcription callbacks are ignored.
- Updated transitive `body-parser` and `ws` dependencies in both lockfiles. The full npm audit reported zero known vulnerabilities at verification time.

## Verification

- 169 automated tests passed, zero failed or skipped, including nine new regression tests covering queues, quota failure, timer identity/arithmetic, dates, card merge/grading and concurrent snapshots.
- TypeScript checking, production build and payload/schema validation passed. Schema validation covers eight migration files, 15 tables and 75 payload keys; it does not execute or fully verify SQL policies.
- Chrome: shared timer pause/resume across two tabs, reload, interrupted finish recovery, countdown suspension with exact saved duration, manual history editing, large-image quota fallback, ordinary/Q&A/cloze card creation and editing, planner month/holiday/goal operations, simulator Persian digits/caret/bounds and exam tooltip bounds.
- 130 viewport/theme checks across 13 screens found no overflow, theme mismatch, page/console or HTTP failures. 96 offline checks found zero errors. Backup completion dialogs closed in both themes.
- Service-worker install, waiting update, deferred acceptance, reload, local-data preservation and old-cache cleanup passed in Chrome.
- QA used isolated browser data; no real study records were changed.

## Practical limits

Real authenticated Supabase sync, RLS enforcement, production cloud restore, live AI providers, microphone hardware and physical mobile devices require separate integration verification. GitHub Pages serves the static application; the optional Express AI service requires its own deployment and configuration.

Elapsed time across browser closure uses the system wall clock. A manual clock adjustment while the application is closed cannot be distinguished reliably from elapsed time without an external trusted clock; long gaps retain the existing user reconciliation prompt. Multi-tab synchronization covers sequential state changes and duplicate finish prevention, not a distributed lock against simultaneous conflicting commands. These checks do not establish that every possible feature or failure mode is defect-free.
