# Round 2 functional review: areas 1–6

**Reviewer:** an independent functional QA reviewer who built none of the slices.
**Date:** 6–7 November 2026.
**Rubric:** [contract.md](contract.md), areas 1–6, including the binding revisions and the scoring hardening.

**Verdict:** fail. No area in 1–6 is free of open defects. There is 1 open P1 and 4 open P2s. Area totals are 8.0, 8.0, 8.0, 8.5, 9.5 and 8.0.

## Setup and method

**Environment.** The tested app is the frozen production build at `http://localhost:5196`, using the API at `5195` and the file store at `/tmp/three-acts-cms-r2`.
- One run happened on `5194` (Vite dev): the first authoring run, before the orchestrator asked me to switch. Every step in it was repeated on 5196 with the same results, and no HMR reload was observed.
- `file:line` references point to the source as it stood during the review. Fixes were landing in source at the same time, so some lines may have moved.

**Isolation.**
- Every browser run used its own `browser.newContext()` at 1440×1000.
- Fixtures were prefixed "QA review" and created through the API or the UI.
- Promotion was always scoped with `{ collectionId: "article-categories" }`, and only after the API showed that the collection's queue held nothing but my fixture.
- `/api/deploy` was route-aborted or stubbed to 503.
- "Publish site → Publish" was never clicked, and no deploy was triggered.

**New scripts** (all in `docs/reviews/cms-workflow-audit/round-2/browser/`):
- `review-authoring.js`
- `review-organization.js`
- `review-media.js`
- `review-publishing.js`
- `review-import-export.js`
- `review-settings.js`

**Re-run existing scripts** (round-2 scripts, against 5196):
- `autosave.js`: 29 PASS.
- `status-validation.js`: 14 PASS, after a caret fix. The first failure was a script artifact: `press('End')` on a wrapped textarea. A probe showed the edit really is saved before the refused queue.
- `publish-actions.js`: 22 PASS.
- `unpublish.js`: 3 PASS.
- `publication.js`: 9 PASS, with the deploy stubbed to 503.
- `never-dirty.js`: 109 records opened, 0 writes.

**Logs and screenshots** are in `output/playwright/cms-audit-r2/review-functional/`:
- `review-*.log` and `rerun-*.log`;
- screenshots `review-*.png`;
- the exported CSV `review-articles-20261106-2352.csv`.

**Repository checks** (run once from the repo root):

| Command | Result | Log |
| --- | --- | --- |
| `npm test` | 489 tests, 0 failures | `npm-test.log` |
| `npm run typecheck` | api, cms and web clean; astro check 0 errors | `typecheck.log` |
| `npm run lint` | exit 0 | `lint.log` |

**Cleanup.** All fixtures were deleted. Site settings (status draft, `@threeacts`) and the Licences page (published) were restored through the API. A final sweep found no "QA review" or `qa-review` record in any CMS collection or on the public content route.

## Findings

| ID | Sev | Area | Finding | Repro | Suggested fix | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | **P1** | 6, 4 | **Page SEO edits to a live page can never be published from the UI.** Saving makes the page a Draft. The page editor offers only Save. Page settings are not in the CMS sidebar, and "Publish site" promotes only queued items. The public route keeps the old values. | Page → Licences (Published) → change Meta title → Save (or ⌘S). The status becomes Draft and the only buttons are Save and Browse files. `GET /api/content/collections/page-settings/records` still returns metaTitle "Licences". | Give the page header the same contextual publish actions as records (`planPublishActions`: Queue to publish, Move back to draft, Unpublish, Revert to live). The minimum fix is a "Save and queue" path. Add a browser test. | `review-settings.log`; `review-settings-page-saved.png`. `page-settings-view.tsx:115,135` call `handleSave()` without a status; `collection-engine.ts:181-182` turns published plus changes into a draft. |
| F2 | **P2** | 3 | **Replacing an unavailable reference saves an empty value.** With author `ghost-author-qa (unavailable)`, choosing "Maya Rosenberg" stores `author=""` and the trigger shows "Select author…". The same happens for a category chosen by keyboard ("None"). This contradicts the inline promise "choose a replacement when ready". | Set `author: "ghost-author-qa"` through the API → open the article → Author → Maya Rosenberg → wait for autosave. GET returns `author: ""`. Reproduced 4/4 (pointer, pointer after 700 ms, keyboard, category). A second pick from the now-empty value works. | Keep the item list stable when the value changes. The appended "(unavailable)" option is removed in the same render, and Base UI then emits `null` → `""` (`reference-control.tsx:54-57`, `select.tsx:20`). Ignore a null emission that does not come from a user choice. Add a regression test. | `review-media.log` (probes) |
| F3 | **P2** | 1 | **A unique-field clash during autosave is treated as a retryable save failure, not as field-level validation.** The status reads "Couldn't save", and the banner says "Slug must be unique… Your changes are kept here **and will be retried**", with a Retry button. Slug gets no inline error or `aria-invalid`. If the user puts the saved slug back, the stale error and "Couldn't save" stay, and Retry cannot clear them. | Article → Slug = an existing slug → wait. Then type the original slug back → after 6 s the status is still "Couldn't save" and the alert is still present; clicking Retry changes nothing. Fixing the slug to a new unique value does save. | Map `validation` errors that carry `details.field` to the inline field error, as the refused-queue path does, and drop "will be retried" for `invalid` outcomes. In `flush()`, when nothing is dirty, clear `failedState` and `saveIssue` (`autosave-queue.ts:207`, `record-editor.tsx:543`). | `review-authoring.log`; `review-authoring-duplicate-slug.png` |
| F4 | **P2** | 2, 4 | **Deleting a live record gives no live-site warning and removes it from the public route at once, outside the publish queue.** Both the editor and bulk dialogs say only "This cannot be undone." | Promote a fixture → open it → Delete. The dialog reads "Delete …? This record will be deleted. This cannot be undone." After confirming, the public route no longer lists it, with no publish run. The bulk delete of 4 records, one of them live, behaves the same. | State that live items are included and that they leave the site, for example "1 of these is live…". Consider requiring Unpublish first, or deleting only the draft and letting the next publish remove the live record. | `review-publishing.log`; `review-pub-delete-live.png`; `review-organization.log`. `record-editor.tsx:220`; bulk dialog in `cms-workspace.tsx` |
| F5 | **P2** | 2, 4 | **A bulk queue refusal does not say which record failed.** The batch is safely refused with no partial queue, but the toast reads "Something went wrong — Slug is required." Across a large selection the editor cannot find the culprit. | Article categories → Select → choose one valid record and one with an empty slug → Update items → Queue to publish. | Return per-record errors from `setPublishStatus` (record id and title plus field), as in `service.ts:496`. Show "Can't queue 1 of 2: 'X' — Slug is required", with an option to queue the valid ones. Drop the "Something went wrong" framing. | `review-organization.log`; `review-org-bulk-invalid.png` |
| F6 | P3 | 1 | A refused queue names only the **first** missing required field. An article missing a cover, author and date needs three attempts. | Queue a new article that has only a title, slug, excerpt and body → "Cover image is required." only. | Collect every field error in `validateForPublish` and show all of them inline. | `review-authoring.log`; `review-authoring-required.png` |
| F7 | P3 | 2 | Search does not match the reference names shown in the table: "Maya Rosenberg" returns 0 of her 4 articles. | Articles → search "Maya Rosenberg". | Include the resolved reference labels in `recordMatchesSearch` (`record-query.ts:21`). | `review-organization.log` |
| F8 | P3 | 2 | The bulk Unpublish title counts every selected item: "Unpublish 3 selected items?" when only 2 are live. | Select 2 live records and 1 never-published one → Unpublish. | Count only records with `liveValues`, and say the others are skipped. | `review-organization.log` |
| F9 | P3 | 3 | A duplicate tag gets only a screen-reader announcement. For sighted users the draft just vanishes. | Tags: "Alpha", Enter, "ALPHA", Enter. | Show a brief visible hint, for example "ALPHA is already added". | `review-media.log`; `tag-input.tsx:30-37` |
| F10 | P3 | 4 | A draft leaks record metadata to the public route: `publishStatus: "draft"` and the draft's `modifiedAt`. The site maps `modifiedAt` to `updatedAt`, which feeds the sitemap `lastmod` and JSON-LD `dateModified`. A private edit therefore changes public dates at the next build. Values are unaffected. | Draft a published FAQ, then compare the public record before and after. | Serve a live snapshot timestamp and the status `published` from `listPublishedRecords` (`collection-engine.ts:81-82`). | `review-publishing.log`; scratch `faqdraft.mjs` output |
| F11 | P3 | 1, 2 | "New Article" POSTs a blank record straight away. Leaving without typing leaves an "Untitled" record, and the shared store had 3 of them from other sessions. | New Article → Back to table: the record count goes 40 → 41 and "Untitled" is listed. | Create the record on the first edit, or delete untouched blank records on leave. | `review-organization.log` note; `review-org-articles-table.png` |
| F12 | P3 | 6, 4 | Site settings **Save silently queues** the record ("Queued to publish"), while Page settings Save makes a draft. The label does not state the effect. | Site → edit Twitter handle → Save: the header reads "Site settings Queued to publish". | Label it "Save and queue", or use the same contextual actions as records (see F1). | `review-settings.log` |
| F13 | P3 | 6 | ⌘/Ctrl+S in Site and Page settings works only when focus is inside the panel. After a guard dialog closes, focus is on the top nav and ⌘S does nothing. The record editor listens on `window`. | Site → edit → click CMS → Cancel → ⌘S: no PUT. | Use a window-level listener while the view is mounted. | `review-settings.log`; `site-settings-view.tsx:383` |
| F14 | P3 | 5 | The import preview does not flag a slug already used by an existing record. The server refusal gives no row number: "Slug must be unique. "…" is already in use." Nothing is created. | Import CSV with an existing article slug. | Check uniqueness against existing records in `previewImport`, and show `details.row` from the error. | `review-import-export.log` |
| F15 | P3 | 2, 3 | Tables show raw select values, for example FAQ topic `account` and product availability `in_stock`. Product reviews and Testimonials store `product` as free-text slugs, with no picker and a slug shown in the table. | Open FAQs, Products, Product reviews. | Render option labels; make `product` a reference field (`registry.ts:164,269`). | `review-media.log`; `review-organization.log` |
| F16 | P3 | 6 | JSON-LD validation checks only syntax: `{"name":"x"}` with no `@type` shows "Valid JSON-LD · 1 object". | Site → Sitewide schema markup. | Warn when an object lacks `@type`. | `review-settings.log`; `schema-markup.ts` |
| F17 | P3 | 2 | 16 of 45 article titles are cut off with an ellipsis in the 1440 px table, and the full text is not exposed (no `title` or tooltip). | Articles table. | Add a `title` attribute or tooltip, or allow two lines in the name column (`record-table.tsx:148`). | `review-org-articles-table.png` |

These were checked and are **not** defects:
- the `status-validation.js` first-run failure (a caret artifact);
- the `review-*` script selector misses noted in the logs, such as CSS uppercase headers and the doubled responsive status text.

## Scores

Scale: 0, 1, 1.5 or 2 per criterion.

### Area 1: Authoring & recovery — **8.0 / 10**

| Criterion | Score | Evidence |
| --- | --- | --- |
| (a) create/edit/duplicate/delete | 1.5 | `review-authoring.log`. New Article creates the record; title, slug and body autosave. Duplicate gives `-copy`, then `-copy-2`, `not_published`, with the body carried over. Delete: Cancel keeps the record; confirm returns 404 and removes the row. **Limitation:** F11. |
| (b) long-form rich text | 2 | `review-authoring.log` and the link probe. ⌘B/I/E; toolbar H3, numbered list and Quote; `##` and `- ` input rules; toolbar italic and bullets. Stored as `**`, `*`, backticks, `###`, `1.` and `>`, with `_` kept literal. Paste turns H1 into H2, drops script, table, styles and `javascript:` links, and keeps a safe link. A pasted image is refused with "Images can't go in the body — use the Cover image or Images field." The link popover rejects `javascript:` and `data:` inline and accepts mailto, `/path` and https; a bare domain gets `https://`. Formatting survives a reload, and reopening writes nothing. |
| (c) required/unique/typed validation | 1 | Required: inline, `aria-invalid` and Show field work (`status-validation` re-run, 14 PASS), but only one field is named at a time (F6). **Unique:** a banner only, no field marker, a false retry promise and a stuck error (F3, P2). Typed: number inputs filter letters (`12abc` → `12`); the import rejects bad dates, numbers and booleans. |
| (d) work protection | 2 | `rerun-autosave.log` (29 PASS): coalescing, in-flight merge, no concurrent PUTs, conflict pause plus Reload latest, flushes on record, back and collection switches, and a guard on leaving with an unsavable edit. Mine: Back mid-debounce flushes; a browser reload prompts `beforeunload`; the explicit-save guard's Cancel keeps and Discard drops (`review-authoring.log`). |
| (e) save-state clarity and keyboard save | 1.5 | States shown: Saving…, Saved, Couldn't save plus Retry (offline abort, then Retry persists), "Not saved — changed elsewhere" and Unsaved changes. ⌘/Ctrl+S sends the PUT in 3 ms. **Limitation:** validation failures show as retryable and the state goes stale (F3). |

### Area 2: Organization & bulk — **8.0 / 10**

| Criterion | Score | Evidence |
| --- | --- | --- |
| (a) navigation and legibility | 1.5 | 12 sidebar collections each open their own table with the API count. A Status column with labels; the editor list pane shows status beside each title. **Limitations:** F17 truncation; F15 raw values; F11 "Untitled" clutter. `review-organization.log`, `review-org-articles-table.png` |
| (b) search and no-results recovery | 1.5 | Title search narrows the list and shows "3 of 45 records". The no-results state reads "No articles match this view. Try a different search or status.", and Clear search and filters restores the full list. **Limitation:** F7. |
| (c) status filtering | 2 | Published 29/29, Draft 5/5, Queued 4/4 and Unpublished 7/7 each match the API, and every row has that status. Filtering combines with sort. |
| (d) sorting | 2 | Name A–Z in collator order; Z–A reversed; Newest created and Recently modified match the API `createdAt` and `modifiedAt` order. |
| (e) bulk | 1 | The selection count is shown. Hidden selections are dropped when filtered (3 → 1). Bulk queue: none is partial, and all 3 are queued. Unpublish and Delete confirm with counts, and Cancel is safe. **But:** F5 (P2, the failing record is not named), F4 (P2, no live warning on delete), F8. |

### Area 3: Media & relationships — **8.0 / 10**

| Criterion | Score | Evidence |
| --- | --- | --- |
| (a) typed image/file/video | 2 | Cover SVG stored with `src`, `width` and `height` and loads in the editor. A PDF on the image field is refused with "That file type isn't accepted here." (`review-media-wrong-type.png`). Video and PDF are stored as typed JSON with play and open links that persist. `review-media.log`, `review-media-product-files.png` |
| (b) alt text and gallery order | 2 | Cover alt persists. Three images are added in order, with alt text per image. ArrowDown reorders and focus follows; a pointer drag reorders. The stored order equals the editor order and survives a reload (`review-media-gallery.png`). |
| (c) human-readable references | 1.5 | Author and Category are chosen by name and stored as slugs. Tables show "Maya Rosenberg", "Guides" and the product category "Bundles". **Limitation:** F15 (Product reviews and Testimonials use slugs). |
| (d) unknown/missing references | 1 | The table shows `ghost-author-qa (missing reference)`. The editor shows "(unavailable)" plus a keep note, opening writes nothing, and the editor still works. **But** replacing the value saves an empty one (F2, P2). |
| (e) tags as tokens | 1.5 | Enter and comma add tags; paste splits on commas; duplicates are removed case-insensitively; the remove button, Backspace and blur commit all work. Stored as `Alpha, gamma, pending tag`, and the tokens persist after a reload. **Limitation:** F9 (no visible duplicate feedback). |

### Area 4: Publishing safety & clarity — **8.5 / 10**

| Criterion | Score | Evidence |
| --- | --- | --- |
| (a) live snapshot kept by drafts and autosave | 1.5 | Public values are unchanged during autosaved drafts of an article, a FAQ (rich text) and a category (`rerun-existing.log`, `review-publishing.log`). **Limitation:** F10 (status and `modifiedAt` leak). |
| (b) queue validation parity | 1.5 | The editor refusal shows a banner, an inline error, Show field and no automatic retry (14 PASS). The bulk path enforces the same rules, with no partial queue. **Limitation:** bulk feedback has no record identity (F5), and only one field is named at a time (F6). |
| (c) contextual primary action per status | 1.5 | Not published, queued (with and without a live version), published and clean, draft with a live version, and unpublished: all are correct, and none is a no-op (22 PASS plus `review-publishing.log`, `review-pub-queued-with-live.png`). **But** settings records break the model: a Page draft has no forward action (F1), and Site Save silently queues (F12). |
| (d) progress, failure and retry | 2 | `publication.js` re-run: the review lists the queue, Cancel changes nothing, publish promotes, then a 503 offers "Retry site rebuild" with copy that states its scope, and the retry does not promote the newly queued item. My review dialog's groups match the API queue per collection (`review-pub-review-dialog.png`). |
| (e) unpublish vs draft; revert to live | 2 | The Unpublish dialog points to Revert as the alternative. Unpublish keeps the draft values and drops the live snapshot, and the record leaves the public route. Revert covers text, image JSON, gallery, file and video, number, boolean and rich text (22 PASS); FAQ revert passes too. |

### Area 5: Import / export — **9.5 / 10**

| Criterion | Score | Evidence |
| --- | --- | --- |
| (a) CSV parse and map | 2 | Quoted commas, multiline cells and doubled quotes parse. Columns map automatically by key or label, and unmapped ones show "— Ignore —". `review-import-export.log`, `review-io-import-preview.png` |
| (b) valid-import feedback | 2 | "Creates 1 new unpublished record. Existing records are never updated. IDs, publish status and read-only fields are ignored." A preview region is shown, and the record appears as `not_published`. |
| (c) row-level failure clarity | 1.5 | Examples: "Row 3 · Sort order must be a number.", "Row 4 · Slug duplicates row 2.", "Row 2 · Published at must be a valid date/time." and "Row 2 · Featured must be true or false." Import stays blocked until they are fixed (`review-io-row-errors.png`). **Limitation:** F14. |
| (d) selection and full export | 2 | Export view writes exactly the 3 filtered rows. Selected export writes exactly the 2 selected ones. |
| (e) round trip including rich text | 2 | Exported body cells equal the stored Markdown. The imported body equals the CSV cell and renders H2, bold, italic, code, both lists, the quote and the link in the editor, with no write on open. Export → re-import keeps the body, excerpt, tags and date identical (`review-io-imported-editor.png`). |

### Area 6: Settings & SEO — **8.0 / 10**

| Criterion | Score | Evidence |
| --- | --- | --- |
| (a) site settings | 1.5 | Edit → "Unsaved" → Save or ⌘S; the change persists across a remount (`review-settings-site.png`). Redirects can be added, edited and deleted (`review-settings-redirects.png`). **Limitations:** F12, F13. |
| (b) page selection, edit and save | 1 | Selecting, editing and saving all work. **But** a saved change to a live page cannot be queued or published (F1, P1). |
| (c) SEO previews and fallbacks | 2 | Search and social previews update live. Empty meta, OG and search titles fall back to the page name, the placeholders show the fallbacks, and the social preview falls back to the meta title. |
| (d) structured metadata validation | 1.5 | Invalid JSON is shown inline with its parser message and disables or blocks Save in both views ("Fix the schema markup before saving."). Valid input shows "Valid JSON-LD · N objects", and a Format button is offered. **Limitation:** F16. |
| (e) navigation safety and legibility | 2 | Guards on switching page and switching tab (Cancel keeps the edit); `beforeunload` fires on reload. The page list shows status labels ("Licences Draft", "Careers Queued to publish"). Settings use the same `max-w-3xl` column as the editor. |

### Totals

| Area | Score |
| --- | --- |
| 1 Authoring & recovery | 8.0 |
| 2 Organization & bulk | 8.0 |
| 3 Media & relationships | 8.0 |
| 4 Publishing safety & clarity | 8.5 |
| 5 Import / export | 9.5 |
| 6 Settings & SEO | 8.0 |
| **Mean (areas 1–6)** | **8.33** |

No hard-rule cap was applied:
- **F2** discards an unavailable value the user meant to replace. The reset is visible at once, and a second pick works.
- **F4** is a confirmed delete that warns "cannot be undone".

Both are open P2s and block the pass on their own.

## What I could not verify

- **A real deploy or live-site rebuild.** Deploys were stubbed or aborted. I did not re-run the Astro build from the API (`orch/public-build-results.json`), so I rely on no public build output.
- **A real video file playing.** The upload used 12 fake MP4 bytes; the fields and metadata were verified, but not playback.
- **The spec-sheet wrong-type message.** The component is the same drop zone as the cover, where the refusal was verified, but my selector missed the inline text on the spec-sheet field.
- **A duplicate redirect source.** The script branch did not run.
- **The `rel="noopener noreferrer"` output of the web Prose renderer.** I only saw it in source (`apps/web/src/components/ui/prose/prose.tsx`), not in the browser.
- **Hosted Supabase behaviour.**
- **Narrow, 200%-zoom and reduced-motion functional runs.** These are left to the visual/UX reviewer.
- **The `publishQueued` preflight rejecting an invalid queued record during a site-wide publish.** It cannot be reached without seeding invalid queued data, and I did not run a site-wide publish.
