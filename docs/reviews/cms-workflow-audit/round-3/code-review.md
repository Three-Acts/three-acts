# Round 3 independent code review — core and composition

Reviewer: independent. I did not build the core or interface changes. Reviewed the current source against [round-3 contract](contract.md), area 9 in the frozen [round-2 contract](../round-2/contract.md), and the current code review checklist. Source review, focused regressions, and candidate 4 browser evidence are complete.

## Verdict

**Area 9: 9.5 / 10. No open P1/P2 found in reviewed code.**

The previous N1 data-loss defect is fixed. Current duplicate protection covers explicit-save and autosave records. The browser-found duplicate/CSV validation regression is also fixed: duplicate creates an incomplete editable placeholder through `createRecord`, while save and CSV import still enforce required Code. N7's New-record cleanup now uses tab-scoped session storage and Web Locks claims; same-tab cleanup waits for the Web Lock release to settle before requesting exclusive cleanup. `saveAsNew` merges edits made while both create and list requests are in flight. N8 queued revert writes the draft state and resolves the server record to published. The rich-text selection-loss regression is fixed: the editor stores and maps the selected range independently of focus, then restores it before applying or removing a link.

No concrete remaining prop/ref forwarding defect was found in the reviewed composition surfaces. In particular, the old F7 residues are fixed: toolbar actions and titles accept DOM props and refs; editor header/body/footer parts preserve them; `ScrollArea` has a separate viewport-props contract for focus and scrolling behavior. `FieldControl` remains a field-type dispatcher; I found no user-facing harm that warrants a deduction for that design.

### Criterion scores

| Criterion | Score | Evidence |
| --- | ---: | --- |
| (a) Semantic Base UI and `render` composition | 2 | `Button`/`PanelHeader` accept Base UI composition through `render`; the TipTap toolbar composes Toolbar buttons with Toggle and Popover triggers. See `apps/cms/src/components/atoms/button.tsx:6-14`, `panel-header.tsx:6-19`, and `rich-text/rich-text-editor.tsx:267-278,336-409`. |
| (b) Compound composition; no collection-id hardcoding | 2 | `RecordEditor` uses a stable `EditorSource`; `RecordsToolbar` exposes independent parts. Registry fields provide creation defaults and source descriptions. CMS source search found no collection-specific ID checks in editor/workspace behavior. See `components/editor/record-editor.tsx:61-90` and `components/workspace/records-toolbar.tsx:29-195`. |
| (c) Focused state/actions and async integrity | 2 | The controller separates collection/list/session views and actions (`workspace/controller.ts:80-101`). Targeted session tests cover queued revert, delayed save-as-new and Web Lock cleanup. `saveAsNew` merges current values against the captured starting values before installing the created record (`workspace/record-session.ts:815-843`). |
| (d) Provider-neutral contracts and shared format module | 2 | API and mock share schema validation, computed fields, reference checks and publish model. `packages/cms-schema/src/rich-text.ts` is the shared body format module. API and mock lifecycle tests cover data-mode required fields and redirect defaults. |
| (e) Meaningful automated verification | 1.5 | Root reports 579/579 tests, clean typecheck/lint and unchanged schema. This review independently ran 64 targeted test executions across session, claim, revert, API/mock validation, import preview, composition, class merging and duplicate/import behavior. Three isolated-copy mutation checks below failed as expected. Candidate 3's API-backed rich-text replay stored the URL after the label and failed its assertion; candidate 4 stores `[Read the docs](https://threeacts.dev/docs)` and passes. The candidate 4 focused selection test also forces the live ProseMirror selection to an empty caret while the popover remains open, verifies the original range is applied, and checks empty-caret insertion. |

Raw total: **9.5 / 10**. The five criteria total 9.5; no hard-rule cap applies based on the reviewed source and targeted repros.

## Targeted verification

Independent current-source command:

```text
npx tsx --test \
  apps/cms/tests/composable-parts.test.ts \
  packages/utils/src/class-names.test.ts \
  apps/cms/tests/record-session.test.ts \
  apps/cms/tests/untouched-new.test.ts \
  apps/cms/tests/workspace-loop2.test.ts \
  apps/api/api/_lib/cms/lifecycle-validation.test.ts \
  apps/cms/tests/lifecycle-validation.test.ts \
  apps/cms/tests/import-preview.test.ts
```

Result: **51 tests passed, 0 failed**. The baseline session/claim set also passed **26/26** in a fresh temporary source copy at `/tmp/three-acts-code-review.urjbTG`.

After the browser-discovered duplicate/import regression was fixed, I independently ran `npx tsx --test apps/cms/tests/duplicate-required-data.test.ts apps/cms/tests/record-session-switch.test.ts`: **13 tests passed, 0 failed**. The new real-mock-adapter regression proves that duplicating a discount code yields an editable placeholder with a blank unique Code, while explicit save and CSV import reject a blank required Code.

Candidate 4 browser evidence: `output/playwright/cms-audit-r3/controls/candidate-4-model/link-selection-results.json` records **9/9** assertions, including an explicit empty ProseMirror selection (`from: 1, to: 1`) while the link form remains open, restoring the selected phrase on Apply, persisted Markdown, and link-at-caret behavior. `output/playwright/cms-audit-r3/functional/richtext-link-candidate3.log` is the before-fix failure; `richtext-link-candidate4.log` passes. An attempt to run the candidate 3 static bundle through a simple file server could not reach the CMS workspace UI and is inconclusive; I do not count it as mutation evidence.

Revert/mutation spot-checks ran only in that isolated copy; shared workspace source was not mutated:

- Removed the failed-exclusive-claim guard: the duplicated-tab test fails because it deletes `new1`.
- Changed `revertToLive` to submit `queued_to_publish`: the queued-revert test fails.
- Removed the `mergeRecordResponse` in `saveAsNew`: the delayed create/list test loses “Typed while listing” and fails.

These tests detect the behavioral regressions they were added to prevent.

## Reviewed edge and verification limits

- `EditorActions.saveAsNew` is optional and remains optional through `useLocalSource`; workspace sources provide it, and the alert renders it only for create-capable collections (`record-editor.tsx:61-90,112-120,866`; `local-source.ts:60-80`).
- `Body` forwards root props/ref through `ScrollArea`, while `viewportProps` reaches the actual scroll viewport (`record-editor-layout.tsx:54-83`; `atoms/scroll-area.tsx:5-20`). Toolbar actions forward to `Button`/Base UI trigger parts (`records-toolbar.tsx:40-195`).
- The per-editor link selection extension is instantiated inside the editor's memoized extension set (`rich-text-editor.tsx:22-45,489`). Its shared `PluginKey` is a key descriptor; each editor state receives a distinct plugin instance. No multi-editor collision was found by source inspection.
- Redirect placeholders remain intentionally creatable before required fields are filled. Normal CMS creation passes the registry's 301 default; explicit-save and import paths reject a blank code, and public mapping falls back to 301. A direct API create call that explicitly supplies an empty `statusCode` can still create a blank placeholder because the create path allows incomplete records. I did not classify that as a blocking defect: no normal CMS UI path produces it, and changing placeholder semantics would expand scope.
- The independent functional and interface reviews report candidate 4 passing their scoped workflows. This code score reflects area 9 evidence; it does not establish parity with all Webflow or Rojo behavior beyond the audited contract.
