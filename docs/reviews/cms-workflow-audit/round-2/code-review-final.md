# Round 2: final independent code review (area 9, code quality and composability)

Reviewer: independent. I did not build any slice and did not write the first code review. Reviewed 7 November 2026, 00:45–01:45 SAST, against [contract.md](contract.md) (the area 9 row, the binding revisions, and "Scoring hardening"). The scope was every file in [changed-files.txt](changed-files.txt), with priority on `apps/cms/src/workspace/**`. No source file was edited. Mutations ran only in a scratch mirror.

## Verdict

**Area 9: 7.0 / 10 raw, capped at 6.0. Not passing.**

- There is **one open P1, N1**: Duplicate drops unsaved edits in explicit-save collections. It is reproduced in the real UI on the REST CMS, and in a controller probe.
- It is the same defect class as F1, on the session-switch path that the F1 fix left unguarded. The contract's hard rule (reproducible data loss) caps the area at 6.0. N1 also bears on area 1(d).
- There are no open P2 findings.
- All twelve earlier findings are fixed, or fixed with a small residue. The async core is now sound for publish-workflow collections:
  - per-session generations;
  - load waits for in-flight saves;
  - uploads tracked per session;
  - shutdown disposes the queue.
- Six of six revert mutations are caught by the tests.

The fix for N1 is about one line, plus a test.

## Earlier findings (F1–F12): status

| # | Earlier sev | Status | Evidence |
| --- | --- | --- | --- |
| F1 | P1 | **Fixed for autosave collections.** Not fixed for explicit-save collections: see **N1**. | `record-session.ts:687` flushes before Duplicate and abandons it if the flush fails. The merge is per session, `isCurrentTarget(target)` at `:385`. `load` settles saves for that record and re-reads on overlap (`:465-469`). Earlier probes `duplicate-pending` and `reopen-race` now **pass**: the original keeps "New title" and the server holds "Typed by the editor". Tests in `record-session-switch.test.ts:29,64,94`. Mutations M1 and M2 make them fail. |
| F2 | P2 | **Fixed** | The guard settles uploads first (`navigation.tsx:41-45`). `flush()` and `save()` settle uploads (`record-session.ts:538,546`). Uploads are keyed by session and only the session's own flag is cleared (`:298-335`). A late upload is reported, not silently dropped (`:325`). The earlier `upload-navigate` probe now prints the "finished uploading after you left that record" error. Tests at `record-session-switch.test.ts:177,201`. |
| F3 | P3 | **Fixed** | Initial parse happens once (`rich-text-editor.tsx:418`). `FieldSlot` has per-field selectors and `memo(FieldControl)` (`record-editor.tsx:752,782-817`). **Measured:** 5 keystrokes in Excerpt re-render 5 `FieldSlot`s and nothing else in the editor (no `Fields`, list or table). Residue: N4 and N5. |
| F4 | P3 | **Fixed** | `shutdown()` flushes, then disposes (`record-session.ts:498-512`). Called from the provider cleanup (`provider.tsx:64`). Test at `record-session-switch.test.ts:228`. |
| F5 | P3 | **Fixed** | Height comes from the registry `size` hint (`field-control.tsx:90-92,375`; `types.ts:132`). There is no `"body"` key check left. |
| F6 | P3 | **Fixed** | `RecordsToolbar` is compound parts (`records-toolbar.tsx:6-140`), composed at `cms-workspace.tsx:331-378`. `RecordEditor.Static` is gone. Redirects use `<RecordEditor.Provider>` + `Root` + `Content` (`redirect-settings-view.tsx:265-289`). |
| F7 | P3 | **Mostly fixed** | `Button` and `PanelHeader` take `ComponentPropsWithRef` and spread props (`button.tsx:6-15`, `panel-header.tsx:6-20`, via `useRender`). `Root` composes the consumer's `onBlur` (`record-editor.tsx:368-371`). Residue, folded into criterion (a): `RecordsToolbar.Root` takes only `{children, title}` (`records-toolbar.tsx:29`); `RecordEditor.Title`/`StatusLine` take only `children` (`record-editor.tsx:491,505`). |
| F8 | P3 | **Fixed** | Confirmation kind outlives `open` (`record-editor.tsx:231,301`). |
| F9 | P3 | **Fixed, with a residue** | (b) A live computed value is reused when the source equals the live source (`computed.ts:38-43`). (a) Link targets are stripped by a local regex (`computed.ts:13`), not the shared `bodyToPlainText`. Format knowledge is duplicated, see N9. |
| F10 | P3 | **Fixed, with a residue** | `invalidateReferenceLabels` runs on save, create, import and delete (`record-session.ts:381,667,726`; `record-list.ts:122,160`). Residue: an invalidation during an in-flight load is lost, see N3. |
| F11 | P3 | **Fixed** | `Record<keyof TAdapter, true>` makes the forward list exhaustive (`lazy-mock-backend.ts:14-37`). |
| F12 | P3 | **Fixed** | `loadError` plus Retry and Back (`record-session.ts:472-479`; `record-editor.tsx:916-944`). Test at `record-session-switch.test.ts:255`. |

## New findings

| # | Sev | Finding | Repro | Fix |
| --- | --- | --- | --- | --- |
| **N1** | **P1** | **Duplicate silently drops unsaved edits in explicit-save collections** (discount codes, product reviews). The editor's Duplicate is still not routed through the navigation guard (`record-editor.tsx:117`; also `MoreActions`, `:454`). `duplicate()` flushes only when `meta.autosaves()` (`record-session.ts:687`). For a dirty explicit-save record it copies the draft, then `openSession(copy)` (`:732`). The original's edits are discarded with no "Discard unsaved changes?" prompt, which every other navigation shows. Edits to a unique field are lost outright, because the copy blanks unique fields (`:720-722`). For discount codes that is `code`, the title field. No test covers a non-editorial collection: every session test uses `mode: "editorial"`. | **Browser, REST :5194** (`scratchpad/final-review/browser/explicit-duplicate.mjs`; fixture created through the API and deleted afterwards): Discount codes → open the fixture → change Code to `…X` and Amount to 25. The status reads **"Unsaved changes"**. Click Duplicate. Result: no dialog; the editor shows "Untitled" (the copy, code blank, amount 25). The original on the server still has the old code and amount 10. **The typed code exists nowhere.** Screenshot: `browser/explicit-duplicate-after.png`. **Controller probe** (`probe/explicit-duplicate.test.ts`): `autosaves: false`, dirty, then after `duplicate()` the original is unchanged, the copy is `{"code":"","amount":15}` and there is no error. | Route `duplicate` through `guard()` in `useWorkspaceSource` (`record-editor.tsx:117`), as `back` already is. Alternatively, in `duplicate()`, return (or ask) when `!meta.autosaves() && selectIsDirty(store.get())`. Add a `mode: "data"` case to `record-session-switch.test.ts`. |
| N2 | P3 | **Typing during "Publish site" causes a self-inflicted conflict.** `publishQueued` bumps `modifiedAt` on every queued record (`collection-engine.ts:200-215`). `usePublish` neither flushes nor pauses the open session (`use-publish.ts:68`). The follow-up `list.refresh()` skips the open record whenever it is dirty (`record-list.ts:232`), so the next autosave sends a stale `expectedModifiedAt` and gets a conflict. "Reload latest" then replaces the typed text, with a warning. The window is the publish request plus the refresh. | `probe/publish-during-edit.test.ts`: open a queued record, then `publishQueued()`, type during the request, `list.refresh()`, and wait for the debounce. Result: `hasConflict: true`, autosave `paused`, "This record was changed elsewhere". | In `refresh`, rebase rather than skip: `draft = mergeRecordResponse(lastSaved, draft, server)` and `lastSaved = server`, when no save is in flight. Or `await actions.session.flush()` before `publishQueued`. |
| N3 | P3 | **A reference-label invalidation during an in-flight load is lost.** `invalidateReferenceLabels` sets `loadedAt = 0` and calls `load()`, which returns early while `entry.pending` (`use-reference-labels.ts:30,75-76`). The pending load (possibly read before the second save) then stamps `loadedAt = now`. Two quick edits to an author name can therefore leave other tables showing the first name until a remount after 15 s. Every autosave of a referenced collection also triggers `listCollections` plus a full `listRecords` (`record-session.ts:381`). | Code reading (`use-reference-labels.ts:28-45,70-79`). | Keep a `stale` flag. When a pending load settles with `stale` set, reload. Invalidate only when a label or value field changed. |
| N4 | P3 | **The TipTap toolbar re-renders on every body keystroke.** `RichTextToolbar` is not memoised (`rich-text-editor.tsx:301`), although it has its own `useEditorState` (`:302`). | DevTools-hook render count (`browser/render-count.mjs`, about 4,500-word body): 5 keystrokes give **468 component renders**: `CompositeItem` 75, `TooltipRoot` 60, `ToolbarButton` 60, `Toggle` 45. Excerpt: 51. 20 body keystrokes took about 300 ms wall time, so this is not user-visible yet. | `memo(RichTextToolbar)`; its props are stable. |
| N5 | P3 | **Every save re-renders all fields.** `persist` writes a new `fieldErrors: []` at the start of each save (`record-session.ts:374`), and `Fields` subscribes to it (`record-editor.tsx:762`). The un-memoised `FieldSlot`s (15 of them) all re-render. `memo(FieldControl)` stops it there. | Render count while a save landed: `Fields` 2, `FieldSlot` 31. | Use a shared `EMPTY` constant, or only reset when non-empty. |
| N6 | P3 | **Site settings Save, Queue and ⌘S silently do nothing when the JSON-LD is invalid, or while a save is in flight.** The `onSave` returns `undefined` (`site-settings-view.tsx:214-221`). The Save button stays enabled (`record-editor.tsx:686`). The reason is shown only inline at the JSON-LD field, which may be off-screen. | Code reading. | Disable Save and Queue with the reason, or scroll to the field and focus it (as `showErrorField` does). |
| N7 | P3 | **`FieldSlot` passes `FieldControl` a synthesised `CmsRecord`** with a fake `publishStatus: "draft"` and empty timestamps (`record-editor.tsx:794-800`). That is correct today, because `FieldControl` reads only `values[key]`, `liveValues[key]` and `id`. It is a leaky contract: a future read of `record.publishStatus` is silently wrong. | Code reading (`field-control.tsx:140-142,416`). | Give `FieldControl` `{ value, liveValue, recordId }` props. |
| N8 | P3 | **Collection-id-keyed maps remain in the CMS:** `SITE_SOURCE_COPY` and `CREATE_DEFAULTS` (`lib/records.ts:42-46,68-70`). This predates round 2, but criterion (b) says "no collection-id hardcoding". | grep | Move them into registry fields (`sourceDescription`, `createDefaults`). |
| N9 | P3 | **Domain logic is duplicated outside the shared modules.** The publish-model resolution is implemented twice: `collection-engine.ts:168-189` and `mock-adapter.ts:343-379`. They already differ in the non-workflow `liveValues` case. Reading time strips Markdown links with its own regex (`computed.ts:13`) instead of the content package's plain-text helper. | Code reading. | Export one `resolvePublishSnapshot` from `@three-acts/cms-schema`, used by both. Count words from the shared plain-text helper, passed in or moved down. |

Checked and not defects:

- **Publish model.** Drafts never touch `liveValues`, and client-sent `liveValues` are overridden (`collection-engine.ts:157-160,171-187`). "published" cannot be forged: a mismatch becomes draft.
- **Collector and bulk refusal.** Field errors are aggregated, and a single error is rethrown unchanged (`validation.ts:22-45`). Bulk queue validates every record before any mutation (`service.ts:511`; `validation.ts:55-69`).
- **Rich text.** There is no raw-HTML sink apart from escaped JSON-LD. `isSafeHref` rejects backslash, whitespace, invisible characters, `//`, `javascript:` (any case) and `data:`. I probed `/\evil.com`, `java\nscript:`, and `<script>` round trips.
- **Focus, lazy chunks, never-dirty.** The browser suite covers focus. TipTap (431 kB) and the code editor (427 kB) are separate lazy chunks. Settings, import and editor-pane are lazy too.

## Criterion scores

| Criterion | Score | Evidence |
| --- | --- | --- |
| **(a)** Base UI used semantically, with `render` composition | **1.5** | `Toolbar.Root`/`ToggleGroup`/`Toggle` (`rich-text-editor.tsx:334-345`); `Toolbar.Button render={<Toggle pressed…/>}` (`:354-361`); `render={<Popover.Trigger/>}` (`:275`); `Menu` (`record-editor.tsx:459-475,642-661`); `Tabs` (`:873-880`); `AlertDialog.Close render={<Button/>}` (`confirm-dialog.tsx:37`); `Tooltip.Trigger render={children}` (`tooltip.tsx:25`); `PanelHeader` via `useRender` with ref and props (`panel-header.tsx:14-19`); `Button` with `ComponentPropsWithRef` (`button.tsx:6-15`). **Limitation:** several custom parts still take fixed props only, without ref or spread: `RecordsToolbar.Root` and `Search` (`records-toolbar.tsx:29,62`), and `RecordEditor.Title`/`StatusLine` (`record-editor.tsx:491,505`). |
| **(b)** Compound components over boolean/config props; no collection-id hardcoding | **1.5** | `RecordEditor` is compound over an `EditorSource` context (`record-editor.tsx:75-87,946-976`; `editor-pane.tsx:9-35`). `RecordsToolbar` is compound (`records-toolbar.tsx`). `Static` is retired. Settings reuse the parts through `useLocalSource` (`settings-actions.tsx:40-82`). Editor size comes from the registry (`field-control.tsx:90-92`). **Limitation:** collection-id maps (N8, `lib/records.ts:42,68`). Also noted: `FieldControl` is an 11-prop type dispatcher with `readOnly`/`slugFromTitle` booleans and a synthesised `record` (N7). |
| **(c)** Focused providers/hooks with a stable state/actions interface; async integrity kept | **1** | **Interface:** external store with memoised selector hooks (`store.ts:42-62`, `hooks.ts:22-38`). A swappable `WorkspaceController` exposes `{store, views, actions, meta}` (`controller.ts:80-97`; `provider.tsx:15-17`). One owner for session refs (`record-session.ts:176-195`). **Async:** per-session generations (`:216-248`), load waits for saves (`:465-469`), uploads per session (`:298-335`), serialised queue (`autosave-queue.ts`), shutdown (`:498-512`). **But** there is an open **P1 (N1)**: a session switch path still drops work. N2 and N3 (P3) are also open. |
| **(d)** Provider-neutral contracts; a shared format module | **1.5** | `CmsDataAdapter` has REST, mock and an exhaustive lazy mock (`lazy-mock-backend.ts:14-37`). `createValidationCollector` and `assertRecordsValid` are shared by the API (`service.ts:88-110,511`) and the mock (`mock-adapter.ts:262,411-415`). `applyComputedFields` is shared. One body module serves `Prose`, `BodyContent` and the converter (`convert.ts:140-152`). **Limitation:** duplicated domain logic (N9): the publish model in engine and mock, and a reading-time regex. |
| **(e)** Meaningful automated verification: unit, round trip, browser | **1.5** | 529 tests pass. Round-trip and property tests in `article-body.test.ts`. `npm run test:browser` has an env-driven runner (`scripts/cms-browser-suite.mjs`); 9 of 9 pass. **Reverts caught: 6/6** (below). **Limitation:** the session-switch tests cover only editorial collections, so N1 went through. Browser scripts still default `out` to absolute paths (`browser/autosave.js:12`). |

**Area total:** 1.5 + 1.5 + 1 + 1.5 + 1.5 = **7.0 / 10**, capped at **6.0** by the hard rule (N1, reproducible data loss). **Not passing.**

**To pass:** fix N1 and add a `mode: "data"` Duplicate test that fails before the fix. That lifts the cap and (c) becomes at most 1.5, for 7.5. Reaching 9.0 also needs (a) parts that spread props and refs, (b) N7/N8, (d) N9, (e) coverage of non-editorial switch paths, and N2/N3 for (c) at 2.

## Commands run

| Command | Result |
| --- | --- |
| `npm test` (00:49) | **529 tests, 529 pass, 0 fail** |
| `npm run typecheck` | exit 0; astro check 0 errors, 0 warnings |
| `npm run lint` | exit 0 (api, cms, web) |
| `npm run build:cms` | exit 0. Main chunk 290 kB (90 kB gzip). `rich-text-editor` 431 kB and `code-editor` 427 kB are lazy. `editor` 57 kB; `settings` 41 kB. |
| `CMS_URL=http://localhost:5194 npm run test:browser -- never-dirty autosave status publish-actions switch reference focus bulk settings-publish` | **9/9 scripts passed.** never-dirty: 40 articles, 24 FAQs and 43 products opened, with 0 status or modified changes and no writes. |
| Earlier probes `review/probe/{duplicate-pending,reopen-race,upload-navigate}.test.ts` | All **pass** now: F1 and F2 fixed. |
| `final-review/probe/explicit-duplicate.test.ts` | **fails**: N1 |
| `final-review/browser/explicit-duplicate.mjs` (REST :5194) | N1 reproduced. Fixtures deleted; discount codes are back to 10 seeded records (verified). |
| `final-review/probe/publish-during-edit.test.ts` | `hasConflict: true`: N2 |
| `final-review/probe/href.test.ts` | Unsafe hrefs rejected; `<script>` round-trips as text |
| `final-review/browser/render-count.mjs` (REST :5194; fixture article deleted) | Excerpt: 1 `FieldSlot` per keystroke. Body: about 94 renders per keystroke, all in the toolbar (N4). A save adds 31 `FieldSlot` renders (N5). |
| Revert spot-checks in the scratch mirror `final-review/mut/` (baseline 31/31; the repo was never edited; mirror files byte-identical to the repo afterwards) | **M1** Duplicate flush removed: 2 fail (`record-session-switch` F1 tests). **M2** load no longer settles saves: 1 fails (reopen race). **M3** collector fails fast: 2 fail (`validation-collector.test.ts`). **M4** bulk queue fails on the first record: 1 fails (`lifecycle-validation.test.ts`, "names every failing record"). **M5** import preview ignores existing records: 1 fails (`import-preview.test.ts`). **M6** refused queue keeps the first field only: 1 fails (`workspace-loop2.test.ts`, UX-03). |

Scratch files are under `/private/tmp/claude-501/-Users-Craig-Developer-Projects-three-acts/6d53cbf6-6cfd-499a-a1c8-8239b1f1adc0/scratchpad/final-review/`:

- logs: `test.log`, `typecheck.log`, `lint.log`, `build.log`, `browser1.log`;
- probes: `probe/explicit-duplicate.test.ts`, `probe/publish-during-edit.test.ts`, `probe/href.test.ts`;
- browser scripts: `browser/explicit-duplicate.mjs`, `browser/render-count.mjs`, `browser/list.mjs`;
- screenshot: `browser/explicit-duplicate-after.png`;
- mirror: `mut/`.
