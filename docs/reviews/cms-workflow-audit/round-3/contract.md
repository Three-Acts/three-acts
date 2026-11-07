# CMS score improvement — 7 November 2026

## What

Use the supplied screenshot as the current baseline, superseding the initial round-1 claim. Preserve the [round-2 contract](../round-2/contract.md), all nine five-criterion rubrics, scoring scale, equally weighted mean, scope, evidence requirements and zero-open-P1/P2 gate. Target every area and overall at least 9.0. Do not inflate scores by excluding observed workflow defects.

Screenshot baseline: authoring 8; organization 9.5; media 9.5; publishing 8.5; import/export 10; settings 9; visual 8; interaction/accessibility 7.5; code 6 (explicitly stale, independently reassess). Its raw mean is 8.44 but the stale code score makes that provisional.

Primary finding sources: [functional r3](../round-2/functional-review-r3.md), [interface r3](../round-2/interface-review-r3.md), and [code review](../round-2/code-review-final.md), reconciled with current source. Keep the current neutral dark visual direction, type system, information architecture and contextual actions; refine their observed weaknesses. Existing Webflow and Rojo source research remains applicable; no claim of live Webflow measurement.

## How

Luna subagents, non-conflicting ownership:
- Functional: multi-tab New ownership, queued revert status, explicit-save validation, redirect defaults, truthful terminal save recovery.
- Interface: compact issue navigation/status/landmarks, preview focus, skip links, import feedback, locked slug cues, table legibility, focus restoration and refused-item handoff.
- Controls: media focus, visible link selection, forced colors and touch targets.
- Independent code assessment and later rendered interface/functional review by agents distinct from builders.

Preserve all preexisting work. Starting branch main at 74f2a9ccb9f5999760bc9edff22ad81315c1997a. Checkpoints: /tmp/three-acts-r3-start.patch and /tmp/three-acts-r3-start-untracked.tgz. No commits, hosted changes or deployment. Only disposable local file-backed fixtures. Do not disturb previous review servers/stores.

## Proof

- N7: two same-origin tabs; untouched New survives opening/reloading the other; subsequent edits persist. Reload cleanup cannot delete another live tab's record. Terminal missing record has truthful, usable recovery.
- N8: queued -> Revert becomes published/clean, remains so after debounce, subsequent edit becomes draft; test record, site and page settings.
- N10/N11: required explicit-save fields rejected with inline errors; incomplete editorial drafts remain allowed; new redirect effective code matches editor, table and public response.
- UI findings: actual rendered desktop 1440×1000, mobile 390×844 and 720×500 zoom approximation; focus/keyboard, long content, issue cycle, selected range, forced colors, reduced motion, touch target measurements and axe with manual triage. No claim of native zoom/screen-reader speech testing.
- Code: original review findings checked against current source; meaningful regression tests; stable interfaces/composable props/refs; no unsafe concurrent state merges.
- Integrated root tests/lint/typecheck, CMS build, schema diff and real API-backed Astro build; real REST workflow scripts on isolated local store. Failure logs must cause nonzero verification result, not be counted as pass merely because the script returned.
- Every final criterion cites executed evidence or concrete source with stated limits; independent reviewers issue separate functional, visual, UX and code verdicts. Scores are outcomes, never promises.

Stall budget: three distinct failed fixes for the same class or disproven assumption triggers Define/Build strategic reset. Keep the user's goal and thresholds fixed.

## User direction during build

The user requested “use a phone of 11.5 and keep the spacing dense”. The user then explicitly confirmed “11.5px UI; larger article content”. Use 11.5px UI navigation/labels/controls, dense existing spacing, larger hierarchy and article/preview reading text. Touch target minimums apply to coarse pointers without expanding desktop chrome. Review this final theme at the supported widths.
