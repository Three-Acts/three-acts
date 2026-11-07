# Round 2 — independent code review (area 9: code quality & composability)

Reviewer: independent; did not build any slice. Reviewed 6 November 2026, 23:00–23:40 SAST, against [contract.md](contract.md) (rubric row 9 and the binding revisions). Scope: every file in [changed-files.txt](changed-files.txt), plus the pre-split hook for comparison.

The in-flight fix (refused publish-status changes reported as save failures) landed while this review ran, at about 23:20. Everything in those five files was re-read afterwards, and the checks were re-run on the post-fix tree. That specific known defect is not reported.

## Verdict

**Area 9: 6.5 / 10 raw. Capped at 6.0** by the contract's hard rule, because of a reproducible data-loss defect (F1) in the async layer that criterion 9(c) covers. F1 also bears on area 1(d), "work protection", for the functional reviewer. **Not passing.** There is one open P1 and one open P2.

The architecture itself is strong: an external store with selector hooks, a `{ store/views, actions, meta }` controller, a compound `RecordEditor`, one shared body-format module, and good unit and property tests. The cap comes from two concrete async gaps around session switching (F1, F2). Both have small, local fixes.

## Findings

| # | Sev | Finding | Evidence / repro | Suggested fix |
| --- | --- | --- | --- | --- |
| F1 | **P1** | **Duplicate switches the session without flushing the original, so a pending autosave edit is silently lost.** The editor's Duplicate action is not routed through the navigation guard. `duplicate()` copies the draft, then `openSession(copy)`, which calls `disposeQueue()` and clears the original's debounce timer. Blur-flush hides this only when focus was inside the editor just before the click. Edits made without editor focus are dropped from the original and survive only in the copy. Examples: a gallery drag-reorder (native drag, no focus), or an upload that finishes while focus is elsewhere. A second consequence of the same unguarded switch: if the original's PUT is still in flight and the user reopens it, `load()` adopts the pre-save GET. `persist()` then merges the response into that new session by record id, not by view generation, and the stale values win. The next flush overwrites the saved edit on the server. | `record-editor.tsx:112` (`duplicate: () => void session.duplicate()`, no guard); `record-session.ts:417-460` → `openSession` `:252-254`; merge keyed on id only at `:217`; `load` adopts any read at `:278`. **Browser repro** (mock CMS :5174, Products → "Studio Theme", 2 gallery images): focus outside the editor, drag-reorder 2,1 → 1,2 ("Unsaved changes"), click Duplicate within 1 s, reopen the original. Result: copy order 1,2; **original still 2,1**; no warning. Synthetic DOM events, i.e. Safari/Firefox-macOS click-focus behaviour. A real mouse drag that starts on the image behaves the same way, because mousedown on non-focusable content moves focus to body. **Controller probes** (scratchpad `probe/duplicate-pending.test.ts`): 0 saves, server keeps "Old", copy gets "New title (copy)". `probe/reopen-race.test.ts`: the typed edit lands, then the next flush writes "Old" back over it. | Route Duplicate through `guard()`, or `await actions.flush()` at the top of `duplicate()` and abort on `false`. In `persist`, capture `viewGeneration` and merge into the session only if it is unchanged. In `load`, ignore a read while a save for that record is in flight, or one older than `lastSaved.modifiedAt`. Add a session test for both. |
| F2 | **P2** | **Navigating away during an upload silently discards it.** The guard only checks `isDirty` and `isSaving`, but an upload in progress is neither. When the upload resolves, the record id no longer matches, so the URL is dropped with no message. Separately, the old upload's `finally` clears `uploadingField` even if a newer upload on another record is running. | Guard condition `navigation.tsx:38`; drop at `record-session.ts:492` (also `:558`, `:596`); shared flag cleared at `:521`, `:575`, `:614`. Probe `probe/upload-navigate.test.ts`: mid-upload the guard sees `isDirty=false isSaving=false uploadingField=cover`; after switching, `r1 cover ""`, no error. | Treat `uploadingField !== null` as busy in `guard` (wait, or confirm "Upload in progress"). Track uploads per record id, and only clear the flag the upload set. |
| F3 | P3 | **Per-keystroke work grows with body length.** `Fields` subscribes to the whole record, so every `FieldControl` re-renders on every keystroke (none is memoised). Each `RichTextEditor` re-render then re-evaluates `useRef(canonicalBody(value))` and `content: bodyToDoc(value)`, on top of `docToBody` in `onUpdate`. | `record-editor.tsx:549-552`; `rich-text-editor.tsx:347`, `:360`, `:406-413`. Measured pure conversion cost per keystroke: **1.5 ms** for the longest seed body (287 words) and **14.2 ms** for about 5,000 words, before ProseMirror `getJSON` and React work. | Use lazy initialisers (`useState(() => canonicalBody(value))`) and pass the initial content once. Give each field its own selector (`useEditor(v => v.record?.values[key])`) and memoise `FieldControl`. |
| F4 | P3 | **Autosave timers outlive the workspace.** The provider's unmount cleanup flushes but never disposes the queue. After a failed save followed by sign-out, session expiry or hot reload, the backoff timer keeps retrying every 30 s (the last backoff step repeats) against a dead store. | `provider.tsx:59-63`; `autosave-queue.ts:142-152`. | Expose `session.dispose()` and call it after the final flush in the cleanup. |
| F5 | P3 | **Field-key hardcoding remains.** The editor size is chosen by `field.key === "body"`. This is the same convention-over-registry shape the round removed for collection ids. | `field-control.tsx:293`, `:365`. | Derive it from the registry, e.g. `collection.preview?.body === field.key` or a field `size` hint. |
| F6 | P3 | **Configuration-heavy leaves remain.** `RecordsToolbar` takes 17 props, including five booleans (`canCreate`, `canQueueSelected`, `canUnpublishSelected`, `hasPublishWorkflow`, `selectionMode`). `RecordEditor.Static` keeps a 17-prop adapter for the redirects screen. | `cms-workspace.tsx:251-273`, `records-toolbar.tsx:6`; `record-editor.tsx:725-752`. | Turn the toolbar into compound parts that read `useRecordList` and `useWorkspaceActions`. Migrate redirects to `<RecordEditor.Provider>` and delete `Static`. |
| F7 | P3 | **Custom parts do not uniformly forward refs or spread props.** `PanelHeader` accepts only `children`, `className` and `render`. `Button`'s type omits `ref`. `RecordEditor.Root` spreads `props` after `onBlur={actions.flush}`, so a consumer's `onBlur` silently disables blur-save. | `panel-header.tsx:6-20`; `button.tsx:6`; `record-editor.tsx:270-271`. | Type parts as `ComponentPropsWithRef<…>`, spread the rest, and compose event handlers instead of overriding them. |
| F8 | P3 | **The editor's confirm dialog flips to "Delete …?" while it closes.** `details[confirmation ?? "delete"]` switches content as soon as `confirmation` becomes null, during the popup's 150 ms exit transition. This affects discard, reload, unpublish and revert. | `record-editor.tsx:241`; `styles.css:42-50`. | Keep the last kind until `onOpenChangeComplete(false)`. |
| F9 | P3 | **Computed reading time: two latent issues.** (a) It counts raw Markdown tokens, so `[text](https://…)` URLs count as words, instead of using the shared `bodyToPlainText`. (b) Revert-to-live sends the live body, so the server recomputes reading time from it. If a live snapshot's stored value ever differs from the formula (legacy or hosted rows, or a future words-per-minute change), the values never equal the snapshot and revert never returns the record to *published*. The current seed is consistent: all article live values match. | `computed.ts:11-13`, `:35-41`; `service.ts:106`; `collection-engine.ts:184-185`; scratchpad `reading-time-check.ts` output. | When the source equals the live snapshot's source, take the live computed value. Count words from `bodyToPlainText`. |
| F10 | P3 | **The reference-label cache can call a just-created target "missing".** Entries refresh at most every 15 s and only on mount, and are never invalidated by writes to the target collection. | `use-reference-labels.ts:13`, `:25`, `:61-66`. | Invalidate a collection's entries on create, save or import in that collection. |
| F11 | P3 | **`lazyMockCmsBackend` uses a hand-listed method array cast to `TAdapter`.** A new adapter method would be silently missing at runtime, with no type error. | `lazy-mock-backend.ts:12-18`, `:24-35`. | Type the list as `Record<keyof CmsDataAdapter, true>` (or `satisfies`) so it must be exhaustive. |
| F12 | P3 | **A failed record fetch leaves "Loading record…" indefinitely**, with only a transient toast. | `record-session.ts:273-283`; `cms-workspace.tsx:133`. | Store a load error on the session and render it with Retry and Back. |

Checked and not defects:

- **No raw HTML anywhere.** The only `set:html` sink is JSON-LD, escaped by `escapeJsonLd` (`apps/web/src/lib/seo.ts:7-8`).
- **Link safety is layered.** `isSafeHref` is applied:
  - at paste, through Link `isAllowedUri` (`extensions.ts:257`);
  - at set-link (`rich-text-editor.tsx:146`);
  - at serialisation (`convert.ts:94-96`);
  - in both renderers (`prose.tsx:26-27`, with `rel="noopener noreferrer"` on external links; `body-content.tsx:23`).
- **Never dirty on open.** I re-ran `never-dirty.js`: 107 records, 0 writes.
- **Publish model.** Drafts never touch `liveValues`; status is derived server-side (`collection-engine.ts:173-187`).
- **Selector hooks.** No inline selectors anywhere, so there is no getter churn.
- **Listener cleanup.** Listeners are cleaned up in the provider, rich-text editor, label cache and `⌘S` handler.

## Criterion scores

| Criterion | Score | Evidence |
| --- | --- | --- |
| **(a)** Base UI used semantically, with `render` composition | **1.5** | `Toolbar.Root` with `aria-controls` (`rich-text-editor.tsx:262`); `ToggleGroup` + `Toggle` for block type (`:263-274`); `Toolbar.Button render={<Toggle/>}` for marks and lists (`:291`, `:308`); `Toolbar.Button render={<Popover.Trigger/>}` for the link (`:215-224`); `Tabs` for Write/Preview (`record-editor.tsx` `Content`); `Menu` for publish options; `AlertDialog.Close render={<Button/>}` (`confirm-dialog.tsx:37`); `PanelHeader` via `useRender` (`panel-header.tsx:15-20`); records toolbar uses `Button render={<Toolbar.Button/>}` (`records-toolbar.tsx`); `TagInput` uses Base UI `Input` inside `Field` (`tag-input.tsx:104`). **Limitation:** custom parts do not uniformly forward refs or spread props (F7). |
| **(b)** Compound components over boolean/config props; no collection-id hardcoding | **1** | `RecordEditor` is genuinely compound: parts read an `EditorSource` context, and the screen composes them (`cms-workspace.tsx:320-348`; `record-editor.tsx:73-83`, `:189`, `:695`). There is no collection-id hardcoding: the grep is clean, and `settingsView` and `preview` come from the registry. **But** config-heavy leaves remain: `RecordsToolbar` (17 props, 5 booleans) and the 17-prop `RecordEditor.Static` (F6). Field-key hardcoding (`"body"`) remains too (F5). That is more than one limitation, so the score is 1. |
| **(c)** Focused providers/hooks with a stable state/actions interface; async integrity kept | **1** | **Interface:** an external store with `useSyncExternalStore` and equality-memoised snapshots (`store.ts:42-62`); slice selector hooks (`hooks.ts:22-38`); `WorkspaceController` `{ store, views, actions, meta, connect }` (`controller.ts:74-89`); swappable through the `controller` prop (`provider.tsx:15-17`) and `RecordEditor.Provider` (`record-editor.tsx:82`). **Async:** session refs have one owner (`record-session.ts:129`). The queue serialises, coalesces, pauses on conflict and backs off (`autosave-queue.ts`), and the "never regress baseline" guards are in place. **But** F1 (P1, reproducible data loss on session switch) and F2 (P2) show async integrity is not kept on all switch paths. |
| **(d)** Provider-neutral contracts; one shared format module | **1.5** | `CmsDataAdapter`/`CmsBackend` (`packages/cms-schema/src/types.ts:309-342`) is implemented by REST, mock and lazy mock. Field validation and computed fields are shared by the API and the mock (`service.ts:3-13`, `:106`; mock-adapter diff). The editor contract is `EditorSource` (`record-editor.tsx:73`). One body module, `packages/content/src/article-body.ts`, is used by web `Prose`, CMS `BodyContent`, the TipTap converter (`convert.ts:140-152`), `builders.ts:145`, `:184` and `extract-shop-slugs.ts:21`; a grep finds no other parser. **Limitation:** reading time bypasses the shared plain-text helper (F9a). The lazy-mock contract is not exhaustive by type (F11, minor). |
| **(e)** Meaningful automated verification: unit, round-trip, browser | **1.5** | **Unit:** autosave queue with fake timers (12 tests), record session (9), save state, tags, reference labels. **Round-trip/property:** `article-body.test.ts:407-449` (idempotence, AST reparse), golden corpus `:451-471`, `:357` (no HTML), converter validated against the real schema (`rich-text-convert.test.ts:43`, `:109`). **Reverts caught (4/4):** see below. **Browser:** 10 scripts in `round-2/browser/` with logs in `output/playwright/cms-audit-r2/d-composition/`; I re-ran `never-dirty.js` and it passed. **Limitation:** the browser checks are MCP snippets with hard-coded ports and absolute output paths, and no `npm` script or runner. They are not a repeatable automated suite, and nothing covers the Duplicate path (F1). |

**Area total:** 1.5 + 1 + 1 + 1.5 + 1.5 = **6.5 / 10**, capped at **6.0** (hard rule: reproducible data-loss defect, F1).

## What it would take to pass area 9

1. Fix F1 and F2, each with a session-level test that fails before the fix. Re-run my three probes (paths below); they should then pass.
2. Replace the "body" checks with registry data (F5). Turn `RecordsToolbar` into compound parts, or at least remove its booleans, and retire `RecordEditor.Static` (F6).
3. Make `PanelHeader` and `Button` true parts that forward refs and spread props (F7).
4. Add a runner for the browser scripts (a Playwright config or an `npm run e2e:cms` that takes base URLs from env), so (e) is repeatable.

## Commands run

| Command | Result |
| --- | --- |
| `npm test` (23:19, pre-fix tree) | 484 tests, 484 pass, 0 fail |
| `npm run typecheck` (23:19) | exit 0; astro check 0 errors, 0 warnings |
| `npm run lint` (23:19) | exit 0 (api, cms, web) |
| `npm test` (23:32, post-fix tree) | **489 tests, 489 pass, 0 fail** |
| `npm run typecheck` (23:32) | **exit 0**, 0 errors |
| `npm run lint` (23:32) | **exit 0** |
| Revert spot-checks in scratch copies (`…/scratchpad/review/mut/`; repo untouched, mutation markers absent from the repo files) | Baseline copies 49/49 pass. **M1** conflict no longer pauses (`autosave-queue.ts`) → *"a conflict pauses autosave until resume…"* **fails**. **M3** `isSafeHref` allowlist removed → *"allows only http, https, mailto…"* and *"renders unsafe links as their plain text…"* **fail**. **M4** computed always recomputed → *"keeps the stored value when the source is unchanged…"* **fails**. **M5** baseline-regression guard removed from `record-list.ts` refresh → *"a refresh read that resolves after an autosave never regresses the saved baseline"* **fails** (record-session baseline 9/9). |
| `probe/duplicate-pending.test.ts` (scratchpad) | **fails**: 0 saves; original "Old", copy "New title (copy)" (F1) |
| `probe/reopen-race.test.ts` (scratchpad) | **fails**: after the PUT, draft "Old" / lastSaved "Typed…", dirty; the next flush writes "Old" to the server (F1) |
| `probe/upload-navigate.test.ts` (scratchpad) | upload dropped, no error (F2) |
| Playwright on mock CMS :5174: gallery reorder + Duplicate | original order lost, copy keeps it (F1); in-memory mock only |
| Playwright `round-2/browser/never-dirty.js` on REST :5194/:5195 | PASS: articles 40, FAQs 24, products 43 opened; 0 status/modified changes; no PUT/POST/PATCH/DELETE |
| Rich-text conversion timing (temporary test, deleted immediately) | 1.48 ms per keystroke at 287 words; 14.24 ms at 5,167 words (F3) |
| `reading-time-check.ts` over `apps/api/data/articles.json` | every live `readingTime` equals the formula on the live body (F9b latent only) |

Scratchpad paths, all under `/private/tmp/claude-501/-Users-Craig-Developer-Projects-three-acts/6d53cbf6-6cfd-499a-a1c8-8239b1f1adc0/scratchpad/review/`:

- `probe/duplicate-pending.test.ts`
- `probe/reopen-race.test.ts`
- `probe/upload-navigate.test.ts`
- `mut/`
- `rerun.log`
