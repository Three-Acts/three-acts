# Round 3 initial independent code assessment

Reviewer: independent read-only assessor. Reviewed the current workspace against [round-3 contract](contract.md), the frozen area-9 rubric in [round-2 contract](../round-2/contract.md), and the Factory code-review guidance. No source files were changed.

## Define review

**Approved.** The round-3 contract preserves the existing scope, rubric, evidence bar, no-hosted-mutation constraint and pass threshold. The N7–N11 workstreams and proof requirements are concrete and consistent with the observed findings. The prior interface review's arithmetic also checks out: three criteria at 2 plus two at 1.5 totals 9.0. The earlier concern about needing four perfect criteria was incorrect.

## Current code verdict

**Area 9: raw 8.5 / 10; capped at 6.0 pending N7. Not passing.**

N1 from the previous code review is fixed. A new current-source data-safety defect remains in the untouched-New cleanup. This is also explicitly tracked as N7 in the round-3 contract.

### N7 — shared cleanup marker can delete a record open in another tab (P1)

`record-session.ts:161-169` stores one remembered record under a single origin-wide localStorage key. `create()` writes that marker at `:797-805`. Every workspace startup runs `discardAbandonedNew()` (`controller.ts:145-147`); it reads and removes the shared marker at `record-session.ts:556-560`, fetches the record, then deletes it if its saved timestamp and live snapshot remain unchanged (`:561-565`). No owner tab, lease, active-session registry or cross-tab heartbeat distinguishes a closed tab from a live tab.

Reproducible sequence from this code path: Tab A creates a New record and leaves it untouched; Tab B reloads/opens the CMS and runs startup cleanup; the record still matches the saved timestamp and is deleted; Tab A's later edit/save now targets a missing record. This directly contradicts contract proof N7 and risks losing the live tab's work. Treat as P1 and retain the hard-rule area cap until a two-tab test demonstrates a safe fix. The exact browser sequence was not independently run in this assessment.

### Criterion assessment

| Area 9 criterion | Score | Evidence and limitation |
| --- | ---: | --- |
| (a) Semantic Base UI and `render` composition | 2 | Rich-text toolbar composes Base UI Toolbar buttons with Popover/Toggle parts (`apps/cms/src/components/rich-text/rich-text-editor.tsx:267-278,336-409`); `Button` and `PanelHeader` use Base UI render composition. Record and list composition surfaces now forward ordinary DOM props and refs where applicable (`records-toolbar.tsx:29-37,60-80`; `record-editor.tsx:547-571`). |
| (b) Compound composition, without collection-id hardcoding | 2 | `RecordEditor` and `RecordsToolbar` expose composable parts; registry provides creation defaults and source descriptions. Search found no collection-specific ID branches in CMS component/workspace logic. `FieldControl` is a field-type dispatcher; its type-specific dispatch and mode props are not evidence of a defect by themselves. |
| (c) Focused state/actions and async integrity | 1 | The controller exposes stable views/actions/meta (`workspace/controller.ts:80-101`) and session work is split across focused modules. However, N7 shows an unsafe cross-tab lifecycle path that can delete an active tab's record. |
| (d) Provider-neutral contracts and shared format module | 2 | Workspace depends on `CmsDataAdapter`/storage interfaces; REST and mock adapters implement the shared contract. Rich-text parsing/rendering is centralized in `packages/cms-schema/src/rich-text.ts`; publish snapshot logic is shared in `publish-model.ts`; computed reading-time uses `bodyToPlainText`. |
| (e) Meaningful automated verification | 1.5 | Ran `npx tsx --test apps/cms/tests/record-session-switch.test.ts packages/cms-schema/src/publish-model.test.ts apps/cms/tests/composable-parts.test.ts`: **19 passed, 0 failed**. These cover the fixed Duplicate paths, publish-refresh races, shared status model, and DOM-prop/ref composition. This targeted run does not verify the N7 multi-tab path or replace a current full browser-suite/mutation run. |

Raw total: **8.5 / 10**. The round-2 contract's hard rule caps the affected area at **6.0** for a reproducible data-safety defect. No concrete residual prop/ref forwarding defect was found in the named `RecordsToolbar.Root/Search` or `RecordEditor.Title/StatusLine`; those old review residues are fixed. No automatic deduction is warranted merely because `FieldControl` dispatches by field type or takes mode props.

## Verification limits and next proof

- The targeted command above was run against the current workspace and passed.
- I did not run full root tests, lint, typecheck, builds, browser workflows, or mutation checks.
- Add a deterministic shared-storage two-controller/session test, then the contract's real same-origin two-tab browser scenario. It must prove Tab B startup does not remove Tab A's open New record, Tab A edits persist, and a genuinely abandoned untouched record still has a safe cleanup path.
- Re-review the materially changed cleanup path and rerun the full code-area evidence after that fix.
