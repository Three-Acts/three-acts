# Round 2 functional review (final): areas 1–6

**Reviewer:** an independent functional QA reviewer. I built none of the slices and did not write the previous functional review.
**Date:** 7 November 2026.
**Rubric:** [contract.md](contract.md), areas 1–6, with the binding revisions and the scoring hardening.

**Verdict: fail.** One P2 is open. The mean is 9.33, and every area is at least 9.0, but the hardening rule needs zero open P1/P2.

| Item | Result |
| --- | --- |
| Previous findings | 13 of 17 fixed, 4 partly fixed (F6, F10 and F11 have P3 residuals; F1 is fixed, but promoting page-settings could not be re-run). All 4 previous P2s and the P1 are fixed. |
| New findings | 6: 1 P2 (N2) and 5 P3s |
| Area totals | 9.0, 10.0, 9.0, 9.0, 9.5, 9.5 |

## Setup and method

**Environment.**
- The CMS is the frozen production build on `http://localhost:5196`. It is served by `vite preview` from `scratchpad/cms-frozen-final`.
- The API runs on `5195`, with `CMS_DATA_DIR=/tmp/three-acts-cms-r2-final`, the file backend and open auth.
- Before testing, I backed up the store to `scratchpad/qa-final/store-before/`. I diffed against that backup at the end.

**Shared store.** A second reviewer ("UX final …" fixtures) worked on the same store at the same time.
- Their seeded-record edits bumped two `modifiedAt` values at 22:51:53Z. That failed my first `never-dirty` sweep (`rerun-never-dirty.log`).
- I re-ran the sweep with write logging: 108 records opened, 0 writes, 0 status or `modifiedAt` changes (`final-never-dirty-logged.log`). A targeted probe opened the record 3 times with 0 writes (`final-probe-dirty.log`).
- Someone restarted the API at 01:17:05 (same environment and store). That aborted one settings run, which I re-ran cleanly.

**Isolation.**
- Every run used its own `browser.newContext()` at 1440×1000. The runner was headless Chrome through `playwright-core` (`scratchpad/qa-final/run.mjs`).
- Every fixture was prefixed "QA final" and deleted in the script's `finally` block.
- `/api/deploy` was aborted, or stubbed to 503 in `publication.js`.
- I never clicked Publish site → Publish myself. `publication.js` clicks it with the request rewritten to `{collectionId:"article-categories"}`.
- Each direct `POST /api/cms/publish` named article-categories or authors. Each was made only after the script confirmed that collection's queue held only its own fixture.
- I did not promote page-settings: its queue held Careers and Refunds, which were not mine.

**Scripts** (all in `docs/reviews/cms-workflow-audit/round-2/browser/`):
- New scripts: `final-authoring.js`, `final-organization.js`, `final-media.js`, `final-publishing.js`, `final-import-export.js`, `final-settings.js`, `final-paste.js`, `final-extra.js`, `final-reference-rename.js`, `final-untouched-new.js`.
- Probes: `final-probe-{required,filetype,sitejson,dirty}.js` and `final-never-dirty-logged.js`.
- Re-run existing scripts: `bulk-refusal`, `reference-replace`, `status-validation`, `autosave`, `switch-integrity`, `async-races`, `publication`, `unpublish`.
- I did not re-run `publish-actions.js` or `settings-publish.js`. Both edit the same seeded records (Licences, `article-design-field`) that the other reviewer was using. Fixture-based equivalents are in `final-publishing.js` and `final-settings.js`.

**Evidence.** Logs, screenshots and CSV exports are in `output/playwright/cms-audit-r2/review-functional-final/`.

| Log | PASS | FAIL |
| --- | --- | --- |
| final-authoring | 51 | 2 (N1) |
| final-organization | 31 | 0 |
| final-media | 31 | 0 |
| final-publishing | 25 | 1 (F10) |
| final-import-export | 20 | 0 |
| final-settings | 37 | 0 |
| final-paste | 6 | 0 |
| final-extra | 2 | 3 (N2, N3, N4) |
| final-reference-rename | 0 | 2 (N2) |
| final-untouched-new | 1 | 2 (F11) |
| rerun-autosave | 29 | 0 |
| rerun-status-validation | 17 | 0 |
| rerun-publication | 9 | 0 |
| rerun-async-races | 7 | 0 |
| rerun-bulk-refusal | 5 | 0 |
| rerun-switch-integrity | 5 | 0 |
| rerun-reference-replace | 4 | 0 |
| rerun-unpublish | 3 | 0 |

**Repository checks** (run once):

| Command | Result | Log |
| --- | --- | --- |
| `npm test` | 529 tests, 0 failures | `npm-test.log` |
| `npm run typecheck` | api and cms clean; astro check 0 errors | `typecheck.log` |
| `npm run lint` | exit 0 | `lint.log` |

## Previous findings: status

| ID | Sev | Status | Evidence |
| --- | --- | --- | --- |
| F1 | P1 | **Fixed**, with the promotion step not re-run | Terms page (live) → Meta title edited: "Draft changes — live site unchanged". **Save:** status `draft`; public route unchanged. **Queue to publish:** `queued_to_publish`; public unchanged. **Move to draft**, then **Revert to live:** original values, `published`. ⌘S works with focus on the page list. Not promoted, because the page-settings queue held Careers and Refunds (`final-settings.log`, `final-settings-page-draft.png`, `final-settings-page-queued.png`). Code: `settings-actions.tsx:18-28`. |
| F2 | P2 | **Fixed** | Pointer and keyboard replacement of an unavailable author, and keyboard replacement of an unavailable category, all store the chosen slug. The other unknown value is kept (`final-media.log`, `rerun-reference-replace.log` 4/4). |
| F3 | P2 | **Fixed** | A duplicate slug gives an inline error and `aria-invalid` on Slug, and the status reads "Not saved". The alert says "change the highlighted field", with no retry promise and no Retry button. 1 PUT in 8 s. Putting the saved slug back clears the error. An excerpt edit made meanwhile is saved once the slug is fixed. Leaving asks "Changes not saved…" (`final-authoring.log`, `final-authoring-duplicate-slug.png`; `rerun-status-validation.log` 17/17). |
| F4 | P2 | **Fixed** | Editor: "“…” is live on the site. Deleting it removes it from the site at the next rebuild… Unpublish instead." Bulk: "1 of the 3 selected are live on the site…" (`final-pub-delete-live.png`, `final-org-bulk-delete-live.png`; `record-editor.tsx:233-236`, `cms-workspace.tsx:449-454`). The public content route drops the record at once; the copy describes the static-site effect. |
| F5 | P2 | **Fixed** | "Can't queue 2 of 5. Nothing was changed." names both records with "Slug is required". "Queue the 3 others" queues only the valid ones (`final-org-bulk-refusal.png`; `rerun-bulk-refusal.log`). |
| F6 | P3 | **Partly fixed** | The banner names every field ("5 fields need attention: Excerpt, Body, Cover image, Author, Published at"). Inline errors appear on 4 of 5: the Author reference has none (see N1; `final-probe-required.log`, `final-authoring-required-author.png`). |
| F7 | P3 | **Fixed** | Searching "Maya Rosenberg" finds all 5 of her articles, and "Case studies" finds all 4 in that category (`final-organization.log`; `record-query.ts:29-34`). |
| F8 | P3 | **Fixed** | 2 live + 1 never published → "Unpublish 2 live items? Only the 2 live items of the 3 selected change; the others are left as they are." |
| F9 | P3 | **Fixed** | A visible "Already added" note (`final-media-tag-duplicate.png`; `tag-input.tsx:142-145`). |
| F10 | P3 | **Partly fixed** | The public route now reports `publishStatus: "published"` for a draft (`service.ts:175`). **Still open:** a private FAQ draft changed the public `modifiedAt` from 2026-02-18T09:00Z to 2026-11-06T23:09Z, and it stays changed after Revert (`final-publishing.log`; `collection-engine.ts:73-74` spreads the working record). |
| F11 | P3 | **Partly fixed** | New → Back or a sidebar switch deletes the untouched record (404). New → browser reload, or New → closing the tab, leaves an "Untitled" record, with no prompt (`final-untouched-new.log`; `record-session.ts:186-187,271`). |
| F12 | P3 | **Fixed** | Site settings Save keeps the status (`draft`). The Queue to publish, Move to draft and Revert actions are separate. |
| F13 | P3 | **Fixed** | ⌘S saves site settings with focus on the top bar after the guard is cancelled (1 PUT), and saves a page with focus on the page list. |
| F14 | P3 | **Fixed** | "Row 5 · Slug “case-studies” is already used by an existing record." is shown in the preview, and Import is disabled (`final-io-row-errors.png`; `import-preview.ts:70-71`). |
| F15 | P3 | **Fixed** | FAQ topic and product availability show their labels. Product reviews and Testimonials have a Product picker that stores the slug, and the table shows "Single-Site License". |
| F16 | P3 | **Fixed** | Both views say `Schema markup needs an "@type"…`, set `aria-invalid`, and Save and ⌘S write nothing. `@graph` is accepted (`final-settings.log`, `final-probe-sitejson.log`; `schema-markup.ts:43-53`). |
| F17 | P3 | **Fixed** | 19 titles are truncated at 1440 px; hovering one sets `title` to the full text (`record-table.tsx:228-240`). |

## New findings

### N1 (P3, areas 1 and 4): reference fields get no inline error on a refused queue

The banner names "Author", but the Author picker has no inline message and no `aria-invalid`. The Product picker on product reviews (a required reference) uses the same path.

- **Repro:**
  1. Create an article with only a title and slug through the API.
  2. Open it and click Queue to publish.
  3. The inline errors appear on Excerpt, Body, Cover image and Published at, but not on Author.
- **Cause:** `field-control.tsx:368` renders `<ReferenceControl …>` without the `error` prop that every other branch passes to `FormField`.
- **Fix:**
  1. Thread `error` into `ReferenceControl`.
  2. Render it through `FormField`, with `aria-invalid` on the combobox trigger.
  3. Add a test for the refused queue.
- **Evidence:** `final-probe-required.log`, `final-authoring-required-author.png`.

### N2 (P2, area 3, and area 4 at publish): editing a referenced record's name or slug silently breaks every reference to it

References are stored by slug (`registry.ts:49-50,164,269`, `valueField: "slug"`). A never-live record's slug follows its title (`slug.ts:24-44`), so fixing a typo in the name regenerates the slug. Every article that points at the old slug becomes "(missing reference)". There is no warning, and nothing cascades.

For a live record, the slug warning covers only URLs and redirects. Once the category or author is published, live articles reference a slug that no longer exists.

- **Repro A (never live):**
  1. Create author "QA final rename authr X" (slug linked) and an article whose `author` is that slug.
  2. Open the author and correct "authr" to "author". It autosaves.
  3. The author slug changes from `…-authr-…` to `…-author-…`, the article still stores `…-authr-…`, and the table shows "(missing reference)".
- **Repro B (live):**
  1. Promote a category that an article references.
  2. Edit its slug.
  3. The warning reads "This is live at …/qa-final-rename-cat-…. Publishing a new slug changes the live URL… add a redirect". It says nothing about the referencing article, and the article keeps the old slug.
- **Fix, preferred:** store references by id, or cascade a slug change to the records that reference it (API side, in the same write).
- **Fix, minimum:**
  1. Stop auto-relinking the slug once any record references it.
  2. Show "Used by N articles — changing the slug will unlink them" next to the slug, and in the live-slug warning.
  3. Add a test.
- **Evidence:** `final-reference-rename.log`, `final-extra.log`, `final-extra-rename-broken-reference.png`, `final-extra-renamed-reference.png`.

### N3 (P3, area 3): deleting a record that others reference gives no reference warning

- **Repro:** delete an author that an article references. The dialog says only "This record will be deleted. This cannot be undone."
- **Effect:** the article then shows "(missing reference)".
- **Fix:** count the referencing records (registry `reference.collectionId`) and say "N articles use this author", in the editor dialog (`record-editor.tsx:233-236`) and the bulk dialog (`cms-workspace.tsx:449-454`).
- **Evidence:** `final-extra.log`.

### N4 (P3, area 5): the import preview does not flag references that match no record

- **Repro:** import an article CSV with `author=nobody-by-this-slug` and `category=no-such-category`. The preview reports no issue, and Import is enabled.
- **Effect:** the import creates records with missing references.
- **Fix:** in `import-preview.ts`, check reference columns against the target collection, the way the existing-slug check does at lines 70-71. Report "Row N · Author “x” matches no author."
- **Evidence:** `final-extra.log`.

### N5 (P3, area 3; mainly a11y, area 8): the wrong-file-type refusal is not announced

"That file type isn't accepted here." is a plain `<p>`, with no `role="alert"` or live region and not linked to the input (`image-controls.tsx:14`, `asset-tile.tsx:148`). It is visible on the image, file and video fields. A screen-reader user gets no feedback.

- **Fix:** add `role="alert"`, or a polite live region, and link it with `aria-describedby`.
- **Evidence:** `final-probe-filetype.log`, `final-media-wrong-type.png`.

### N6 (P3, area 6): a redirect's "Permanent" toggle can contradict its status code

The redirect editor shows "Status code: 301 Permanent" and a separate "Permanent: Off" toggle. A new redirect saved as 301 is stored with `permanent:false`. The table also has a Permanent column (`registry.ts:582,592`). The site uses only `statusCode` (`apps/web/astro.config.mjs:56`), so turning "Permanent" on for a 302 does nothing.

- **Fix:** derive `permanent` from `statusCode` and make it read-only, or remove it from the editor and the table.
- **Evidence:** `final-settings.log` (stored redirect values), `final-settings-redirects.png`.

### Not findings

- **Bulk delete copy:** "1 of the 3 selected are live" (`cms-workspace.tsx:452`) is a grammar nit.
- **Selection after a partial queue:** after "Queue the 3 others", all 5 items stay selected, including the 2 refused ones. That is harmless.
- **Script artifacts, not defects:**
  - Shift+Home in TipTap selects the whole document on macOS, so a link applied to everything.
  - Meta+End does not move the caret on macOS.
  - A focus move flushes autosave before ⌘S can be isolated.
  - Option names include their status descriptions.
  - The CMS preview renders links as non-navigating spans with the target in sr-only text (`body-content.tsx:24-26`). The public Prose output adds `rel="noopener noreferrer"` (`apps/web/.../prose.tsx:27`).

## Scores

Scale: 0, 1, 1.5 or 2. A defect is scored against the criterion it most affects. No hard-rule cap applies: N2 loses no values (the raw slug is kept and the reference can be re-picked), and none of the defects blocks accessibility.

### Area 1: Authoring & recovery — 9.0

| Criterion | Score | Evidence |
| --- | --- | --- |
| (a) create/edit/duplicate/delete | 1.5 | **Create:** New focuses Title; the slug is generated as you type ("…-cafe-and-co"), with the note "Generated from the title — edit to override."; a hand-edited slug stops following the title. **Duplicate:** an edit still waiting for autosave is saved to the original, and the copy (`-copy`, unpublished, same rich body) includes it. **Delete:** Cancel keeps the record, confirm returns 404; the never-live dialog has no live warning, the live dialog warns. **Limitation:** F11 residual (reload or close leaves "Untitled"). `final-authoring.log`, `final-untouched-new.log`, `final-pub-delete-live.png` |
| (b) long-form rich text | 2 | ⌘B, ⌘I and ⌘E; toolbar H2; typed `###`; bullets, numbers and quote. Stored as `**bold**`, `*italic*`, `` `code` ``, `##`/`###`, `- `, `1.` and `>`, with `snake_case_name` kept literal. The link popover rejects `javascript:` inline; a bare domain becomes `https://`. Paste keeps the safe link and drops script, table, styles, underline, `javascript:` and `data:`; H1 becomes `##` and H4 becomes `###`. A pasted image is refused with a visible message and the body is unchanged. Formatting survives a reload; opening writes nothing; reading time is computed. `final-authoring.log`, `final-paste.log` |
| (c) required/unique/typed validation | 1.5 | Required: every field is named; inline errors on 4 of 5 (N1). Unique: inline + `aria-invalid`, no retry, recovers. Typed: import rejects a bad date, boolean or number (`final-import-export.log`). |
| (d) work protection | 2 | `rerun-autosave` 29/29, `switch-integrity` 5/5, `async-races` 7/7. Mine: keystrokes typed while offline are kept, and Retry persists them; a conflict pauses autosave (no write in 2.5 s) and offers Reload latest; Back and a sidebar switch flush a pending edit; leaving with an edit that cannot be saved asks first; reload fires `beforeunload`. `final-authoring.log` |
| (e) save-state clarity and keyboard save | 2 | States: Saved; Not saved (validation, with no Retry); Couldn't save + Retry (`final-authoring-offline.png`); Not saved — changed elsewhere; Unsaved changes. ⌘S sends the PUT within 2 ms, and also works in explicit-save collections. |

### Area 2: Organization & bulk — 10.0

| Criterion | Score | Evidence |
| --- | --- | --- |
| (a) navigation and legibility | 2 | Status column with glyphs. The Live marker appears exactly on draft and queued rows that have a live version (3/6 and 2/4). Select labels; reference names; full titles on hover. `final-organization.log`, `final-org-live-marker.png` |
| (b) search and no-results recovery | 2 | Title, author-name and category-name searches all match the API; "N of total records"; the no-results text and Clear restore the list (`final-org-no-results.png`). |
| (c) status filtering | 2 | 29, 6, 4 and 3 rows match the API per status; each option explains its live-site effect. |
| (d) sorting | 2 | Collated A–Z and Z–A; created and modified order match the API; filter and sort combine. |
| (e) bulk | 2 | Named refusal plus "Queue the 3 others"; nothing is partly queued; unpublish counts only live items; delete warns how many are live; Cancel is safe at every step. `final-org-bulk-refusal.png`, `final-org-bulk-delete-live.png` |

### Area 3: Media & relationships — 9.0

| Criterion | Score | Evidence |
| --- | --- | --- |
| (a) typed image/file/video | 2 | A PDF on the cover, a .txt on the spec sheet and a PNG on the video are all refused visibly, and nothing is stored. The SVG cover loads; the PDF and MP4 persist with Open and Play links. N5 (not announced) is scored in area 8. `final-media.log` |
| (b) alt text and gallery order | 2 | Alt text per image; ArrowDown moves an image and focus follows; a drag reorders; the stored order and alt text match and survive a reload (`final-media-gallery.png`). |
| (c) human-readable references | 2 | Author and Category picked by name; tables show names; Product pickers on reviews and testimonials, and the table shows the product name. |
| (d) unknown/missing references | 1 | Handling a missing reference works: the table marker, "(unavailable)" plus a note, no write on open, and replacement by pointer or keyboard (`final-media-unknown-ref-editor.png`). **But** N2 (P2): the CMS itself silently creates missing references when a referenced name or slug changes. N3 (delete) and N4 (import) add no warnings either. |
| (e) tags as tokens | 2 | Enter, comma and paste split; case-insensitive dedupe with a visible "Already added"; the remove button, Backspace and blur commit all work; stored as `Alpha, gamma, pending tag`, and the tokens persist. |

### Area 4: Publishing safety & clarity — 9.0

| Criterion | Score | Evidence |
| --- | --- | --- |
| (a) live snapshot kept by drafts and autosave | 1.5 | Live values are unchanged while drafts autosave (rich-text FAQ, category, page and site settings), and the public status says `published`. **Limitation:** F10 `modifiedAt` leak. |
| (b) queue validation parity | 1.5 | Editor, bulk and API refusals agree: a PUT keeping an invalid record queued is refused with "Name is required". **Limitation:** N1 (no inline error on references). |
| (c) contextual primary action per status | 2 | **Never published:** Queue to publish only. **Queued:** the menu has Move to draft. **Published and clean:** no primary action; Unpublish is in the menu. **Draft with a live version:** Queue, Revert and Unpublish. **Queued with a live version:** Move to draft, Unpublish and Revert. **Unpublished:** Queue only. Settings follow the same model. `final-publishing.log` |
| (d) progress, failure and retry | 2 | `publication.js` 9/9: the review lists the queue and Cancel changes nothing; a 503 offers "Retry site rebuild" with copy that states its scope; the retry promotes nothing. My review-dialog groups match the API queue per collection (`final-pub-review-dialog.png`, `final-publish-failure-retry.png`). |
| (e) unpublish vs draft; revert | 2 | Move to draft keeps the live snapshot. Unpublish keeps the draft values, drops the live snapshot, leaves the public route, and its dialog points to Revert. Revert restores text, textarea, image JSON, rich text and the site's image JSON. A revert made while an edit is still waiting to autosave ends `published` with the live value. `final-publishing.log`, `final-extra.log`, `rerun-unpublish.log` |

### Area 5: Import/export — 9.5

| Criterion | Score | Evidence |
| --- | --- | --- |
| (a) CSV parse and map | 2 | Quoted commas, doubled quotes, CRLF and multiline cells; columns map automatically. |
| (b) valid-import feedback | 2 | "Creates 1 new unpublished record…" with a preview region; the record is created `not_published` and its reading time is computed (`final-io-import-preview.png`). |
| (c) row-level failure clarity | 1.5 | Errors carry the row and field: bad number, in-file duplicate, existing slug, bad date and bad boolean; Import is disabled until they are fixed. **Limitation:** N4. |
| (d) selection and full export | 2 | The filtered "Export view" writes exactly 13 of 13 rows; a selected export writes exactly the selected record with a rich body. |
| (e) round trip including rich text | 2 | The imported body equals the CSV cell. The editor renders H2, H3, bold, italic, code, both lists, the quote and the link, with no write on open. Export → re-import keeps the body, excerpt, tags, date, references, flag and reading time identical. `final-io-imported-editor.png` |

### Area 6: Settings & SEO — 9.5

| Criterion | Score | Evidence |
| --- | --- | --- |
| (a) site settings, including redirects | 1.5 | Save keeps the `draft` status and the public value stays live. ⌘S works from outside the panel. Queue, Move to draft and Revert to live (text and image JSON) all work. Redirects can be created, edited and deleted, and a duplicate source is refused with "Source path must be unique…" (`final-settings-redirect-dup.png`). **Limitation:** N6. |
| (b) page selection, edit and save | 2 | Covered under F1. Promotion was not re-verified (disclosed below). |
| (c) SEO previews and fallbacks | 2 | An empty meta title falls back to the page name in the preview and the placeholder; the search and social previews follow the title. |
| (d) structured metadata validation | 2 | Covered under F16; invalid JSON blocks Save and ⌘S. |
| (e) navigation safety and legibility | 2 | Guards on leaving the site screen and on switching page (Cancel keeps the edit); `beforeunload` on reload, with nothing stored. The page list shows "Terms LIVE, Draft, live version on the site", and the header line shows the live state. |

### Totals

| Area | Score |
| --- | --- |
| 1 Authoring & recovery | 9.0 |
| 2 Organization & bulk | 10.0 |
| 3 Media & relationships | 9.0 |
| 4 Publishing safety & clarity | 9.0 |
| 5 Import/export | 9.5 |
| 6 Settings & SEO | 9.5 |
| **Mean (areas 1–6)** | **9.33** |

Every area is at least 9.0 and the mean is at least 9.0, but **N2 (P2) is open**, so the pass condition fails.

## What I could not verify

- **Promoting page-settings.** Its queue held Careers and Refunds, which belong to someone else. Promotion itself was verified on article-categories and authors.
- **A real deploy or site rebuild, or an Astro build against the API.** Deploys were aborted or stubbed to 503.
- **The publish preflight against an invalid queued record.** It cannot be reached: the API refuses to keep an invalid record queued.
- **Real video playback.** The video was 12 fake bytes.
- **Hosted Supabase.**
- **Narrow, 200%-zoom and reduced-motion runs.** These belong to the visual/UX reviewer.
- **⌘S with focus outside the record editor's fields.** The listener is window-level (`record-editor.tsx:321-333`), but moving focus flushes the edit first. ⌘S from outside the form was verified in the settings views.
- **The number-field letter filter.** I did not re-test it.
- **Re-runs of `publish-actions.js` and `settings-publish.js`.** I skipped them to avoid colliding with the other reviewer on shared seeded records.

## Cleanup

- **Fixtures:** every "QA final" record was deleted. The final sweep found no QA or untitled records, and the queue was back to its pre-review state.
- **Uploads:** 17 orphaned uploads (`qa-*` files, plus one `after-editor-390.png` from my `switch-integrity` run) were deleted from `uploads/`.
- **Records I edited through the UI and restored:** FAQs `faq-what-is-three-acts` and `faq-who-is-it-for`, page Terms, and site settings. Their values, status and live snapshot equal the pre-review backup.
- **Unavoidable residue:** their `modifiedAt` moved, and so did the public FAQ `modifiedAt` (the F10 residual).
- **Not mine:** `article-design-field`, `product-single-site-license` and Licences were touched by the other reviewer.
