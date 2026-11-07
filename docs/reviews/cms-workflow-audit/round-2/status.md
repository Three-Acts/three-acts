# Round 2 status

**Goal:** every rubric area and the overall CMS score ≥ 9.0 against [contract.md](contract.md), with independent evidence, zero open P1/P2.

**Stage:** BUILD ↔ VERIFY (integration). Slices A, B and D are complete; a P2 fix (D) and the independent code review are in flight.

## Constraints

- No commits, deploys or hosted data.
- Preserve uncommitted prior and user work.
- Checkpoint tarball (taken before round 2 started): `/private/tmp/claude-501/-Users-Craig-Developer-Projects-three-acts/6d53cbf6-6cfd-499a-a1c8-8239b1f1adc0/scratchpad/checkpoint-r2-start.tgz` (107 files).

## Servers

| Port | Service |
| --- | --- |
| 5174 | Mock CMS dev |
| 5194 | REST CMS dev → 5195 API (`tsx watch`, file store `/tmp/three-acts-cms-r2`, open auth, `PUBLISH_TOKEN=local-r2`) |
| 5186 / 5185 | Round-1 built preview + API (original code, used for characterisation) |

## Done (orchestrator)

- Re-inspected the live UI; screenshots `output/playwright/cms-audit-r2/00–07`.
- Strategic reset; contract reviewed independently and revisions accepted.
- Prerequisites:
  - `format: rich-text | tags`;
  - `computed` reading time (`packages/cms-schema/src/computed.ts` + tests; wired into the API `buildRecordValues` and the mock adapter);
  - `preview` mapping on articles, FAQs and products.
- Checks: 417 tests pass, typecheck clean, `schema:diff` reports no changes.

## Active slices

| Slice | Scope |
| --- | --- |
| A | Rich text: format, Prose, TipTap, tags, field-control, record preview |
| B | Reference labels in tables, page-list status, settings width, toolbar, login, axe baseline |
| D | Characterisation; split the workspace hook and compound `RecordEditor`; then autosave, contextual actions, revert-to-live, list pane, motion |

## Integration (orchestrator)

**Wiring and cleanup**
- `FieldControl` now receives `fields`.
- Removed the deprecated `RecordEditor` alias; redirects use `RecordEditor.Static`.
- Page sections render at h3.
- Deleted `article-preview.tsx`.
- Word count ignores Markdown markers.
- Products table gained a Category column.

**Fixes**
- The mock backend is lazy-loaded: main chunk 860 → 703 kB (221 kB gzip).
- Alt-text inputs now have their own Base UI Field label. They had been announced as "Cover image".

**Checks**
- 484 tests pass; typecheck, lint and build are clean.
- Never-dirty sweep: 107 records opened with 0 writes (`browser/never-dirty.js`).

**Defect found and handed back**
- Integrated `browser/article-workflow.js` found **P2**: a refused queue is shown as "Couldn't save … will be retried", with no field-level error. Returned to D.

## Next

Integrate, then:

- the full REST browser suite (desktop, narrow, zoom, reduced motion, keyboard, axe);
- a public Astro build with `CONTENT_SOURCE=api`;
- the never-dirty-on-open sweep;
- independent functional, visual/UX and code reviews;
- fix loop, then the scorecard.

## Fix loop 1 (code review: area 9 = 6.0, capped by P1)

**Findings**
- **F1 (P1):** Duplicate dropped edits that were still pending.
- **F2 (P2):** leaving a record mid-upload discarded the upload.
- **F3–F12:** P3 items.

**D fixed**
- F1, F2, F3, F4, F8, F10 and F12.
- F6: `RecordsToolbar` is now compound; `Static` is retired.
- F7: the editor root composes a consumer's `onBlur` with its own.
- New tests in `record-session-switch.test.ts` (7) fail on the pre-fix code.

**Orchestrator fixed**
- F5: editor size comes from the registry `size`.
- F7: `Button` and `PanelHeader` take ref-carrying DOM props.
- F9: reading time ignores link targets and reuses the live value on revert.
- F10: added `invalidateReferenceLabels`.
- F11: exhaustive lazy-mock method map.
- `ApiRequestError` now carries `details`.

**New runner:** `npm run test:browser` (`scripts/cms-browser-suite.mjs`; playwright-core 1.64.1 with the installed Chrome, no browser download).

**Checks**
- 498 tests pass; typecheck, lint and `build:cms` are clean.
- `npm run test:browser`: 11/11 scripts pass on 5194/5195. `article-workflow` is deferred while the reviewers share the queue; it passed earlier, with 23 checks and the public build.

**Frozen review build:** 5196 (scratchpad `cms-frozen`), the state before fix loop 1.

## Fix loop 2 (interface review: area 7 = 6.5, area 8 = 6.0; 7 P2 + 21 P3)

**Decision.** Status labels stay as the user defined them (Published / Draft / Queued to publish / Unpublished). UX-05 is addressed with an explicit "Live" marker, filter descriptions and unified verbs, not renaming.

**Orchestrator**
- UX-03 server side: `createValidationCollector`, so a refused queue names every field (`details.fields`). API and mock are aligned; collector tests added; 500 tests pass.
- UX-23: the registry label is now "Redirects".

**D:** UX-01, 02, 03 (client), 04, 05 (verbs), 06, 07, 11, 12, 17, 20, 21, 22, 26, 27.

**E:** UX-05 (badge and live marker), 08, 09, 10, 13, 14, 15, 16, 18, 19, 24, 25, 28, plus a `RecordTable` `focusRecordId` prop.

**Pending:** the functional review (areas 1–6), run on the frozen build at 5196.

## Functional review results (areas 1–6, mean 8.33; 1 P1, 4 P2)

**Routing and progress**

| Finding | Owner | Change | Status |
| --- | --- | --- | --- |
| F2 (P2) | Orchestrator | Unknown reference options stay stable in the Select | Fixed. `browser/reference-replace.js` fails on the frozen 5196 build and passes on dev (pointer and keyboard). |
| F5 (P2), server | Orchestrator | `assertRecordsValid` in the API and mock: one error with `details.records`, every failing item and field named | Done; lifecycle test added |
| F5, client | D | Show which items failed in the UI | In D's queue |
| F3 (P2) | D | | Sent |
| F4 (P2) | D | | Sent |
| F8 | D | | Sent |
| F9 | E | | Sent |
| F17 | E | | Sent |
| F6 | Orchestrator | Collector, so every missing field is named | Done |
| F10 | Orchestrator | The public route always reports `published` | Done. Limitation: `modifiedAt` is still the working record's; a snapshot timestamp needs a schema column. |
| F14 | Orchestrator | The import preview flags slugs already used by existing records; the API names the refused import row | Done |
| F15 | Orchestrator | Product reviews and testimonials get a product reference picker; select labels are E's UX-14 | Done |
| F16 | Orchestrator | JSON-LD needs `@type` (or `@graph`) | Done |
| F1 (P1), F12, F13 | D, loop 3 | Settings get contextual publish actions; consistent Save semantics; global ⌘S | Next |
| F7 | Loop 3 | Search matches reference labels | Next |

## Loops 2–3 complete → final verification → fresh re-reviews (7 Nov)

**Loop 2**
- D: UX-01–07, 11, 12, 17, 20–22, 26, 27, and F3/F4/F8/F5 on the client.
- E: UX-05 badge with the Live marker, 08–10, 13–16, 18, 19, 24, 25, 28, F9, F17, plus `focusRecordId`.

**Loop 3 (D)**
- F1 P1: settings get contextual publish actions (shared `settings-actions.tsx`), Save writes a draft only, and ⌘S works anywhere (F12, F13).
- F7: search matches reference labels.
- Wiring: the Live marker in the editor and settings, `focusRecordId`, asset labels, Publish review exit motion, and a page-title type step.

**Final checks**
- 529 tests pass; typecheck, lint and `build:cms` are clean.
- Chunks: main 290 kB / 90 kB gzip, atoms 287 / 96, settings 41, editor 57; TipTap 431 / 137 and the code editor are lazy. No chunk is over 500 kB.
- Fresh seeded store at `/tmp/three-acts-cms-r2-final`.
- `npm run test:browser`: **17/17 scripts in one run** (log `output/playwright/cms-audit-r2/orch/final-suite.log`).
- Real Astro build from the API: 166 pages; formatted article, safe links, alt text and plain-text FAQ JSON-LD all PASS (`public-build-results-final.json`).

**Re-review**
- Store reset to a fresh seed; frozen final build on 5196.
- Three fresh independent reviewers started (code, UX, functional), each re-verifying earlier findings plus a fresh pass.

## Final code re-review: area 9 = 7.0, capped at 6.0 by N1 (P1)

**Previous findings:** F1–F12 all confirmed fixed (6/6 mutation checks caught).

**New: N1 (P1)** — Duplicate drops unsaved edits in explicit-save collections. Sent to D, along with N2–N8 and the F7 residue.

**Orchestrator (N9)**
- The publish model is now one shared `resolveSavedStatus` / `sameRecordValues` in `packages/cms-schema/src/publish-model.ts`, used by the engine, Supabase store and mock (+ tests). The three copies are removed.
- The body format moved to `packages/cms-schema/src/rich-text.ts` (the rich-text field contract, subpath `@three-acts/cms-schema/rich-text`); `@three-acts/content` re-exports it unchanged.
- Reading time counts `bodyToPlainText` words.
- Checks: 534 tests pass; typecheck clean.

## Final UX and functional re-reviews

**UX re-review:** area 7 = 7.0, area 8 = 6.5.
- 24 of 28 earlier findings fixed.
- New P2s: UXF-01 (compact header hides status and Revert), UXF-02 (danger button contrast 3.08:1), UXF-03 (Preview can't be scrolled by keyboard), UXF-04 (compact layout breaks the sticky toolbar and the link popover).
- Plus 14 P3s.

**Functional re-review:** every area ≥ 9.0 (1: 9.0, 2: 10, 3: 9.0, 4: 9.0, 5: 9.5, 6: 9.5; mean 9.33), but blocked by N2 (P2): slug-keyed references can be silently orphaned.

**Fix loop 4**

| Owner | Items |
| --- | --- |
| Orchestrator | **N2 server:** `packages/cms-schema/src/references.ts` (`referencingFields`, `referenceUses`, `assertReferencesKept`). API and mock refuse changing a referenced value and name the users. Test added. |
| Orchestrator | **N6:** redirect `permanent` is computed from `statusCode` (`permanent-redirect`); the public route and content mapper derive it too. Tests added; `schema:diff` shows no change. |
| D (after code-review fixes) | UXF-01, 03, 04, 05, 06, 09, 11, 14, 15, 16; N2 client; N3; F11 residue |
| E | UXF-02, 07, 08, 10, 12, 13, 17, 18; N4; N5 |

**Known P3 limitation:** F10 residue. A draft save changes the public `modifiedAt`; the fix needs a snapshot timestamp column (system column + migration).

## Loop 4 complete; round-3 reviews (7 Nov, ~03:30)

**D (after the usage-limit reset)**
- Code review: N1 (P1, explicit-save Duplicate goes through the guard), N2–N8, and the F7 residue, each with a test that failed first.
- Loop 4: UXF-01, 03, 04, 05, 06, 09, 11, 14, 15, 16; N2 client (no auto-rename, "Used by N", inline refusal); N3; F11 residue (localStorage cleanup).
- Five new browser scripts.

**E (loop 4)**
- UXF-02: danger fill 5.51:1.
- UXF-07: import aliases and required markers, and N4 (unknown references).
- UXF-08: redirects table.
- UXF-12: invalid borders.
- UXF-13: forced colors.
- UXF-17: alt-text label.
- N5: file-type error announced.
- UXF-18: atoms barrel split, initial JS 627 → 591 kB raw.

**Checks**
- 568 tests pass; typecheck, lint and build are clean; `schema:diff` reports no changes.
- `npm run test:browser`: **22/22 scripts in one run** on a fresh store (`orch/final-suite-2.log`).
- Public Astro build: 166 pages; formatting, links, alt text and FAQ JSON-LD PASS (`public-build-results-final-2.json`).

**Chunks:** main 231 kB / 73 kB gzip, atoms 244 / 82, editor 99 / 31; TipTap and the code editor are lazy.

**Round-3 reviews:** a fresh store, a new frozen build on 5196, and three fresh reviewers (code, UX, functional).
