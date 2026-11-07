# Round 2 functional review (round 3): areas 1–6

**Reviewer:** an independent functional QA reviewer. I built none of the slices and wrote neither earlier functional review.
**Date:** 7 November 2026.
**Rubric:** [contract.md](contract.md), areas 1–6, with the binding revisions and the scoring hardening.

**Verdict: fail.** Two new P2s are open (N7, N8), and areas 1 and 4 are below 9.0. The mean is 9.08.

| Item | Result |
| --- | --- |
| Previous findings | The blocking P2 (N2) is **fixed**. N1, N3, N4 and N5 are fixed. N6 is fixed for chosen codes, with a residue (N11). The F6 residue is fixed. The F11 residue is fixed for reload and close, but the fix introduced N7. The F10 residue is still open; I judge it P3. |
| New findings | 7: 2 P2 (N7, N8) and 5 P3 (N9–N13) |
| Area totals | 8.0, 9.5, 9.5, 8.5, 10.0, 9.0 |

## Setup and method

**Environment.**
- The CMS is the frozen production build on `http://localhost:5196` (`vite preview` of `scratchpad/cms-frozen-final-2`).
- The API is on `5195`, with the file backend, open auth and `CMS_DATA_DIR=/tmp/three-acts-cms-r2-final`.
- I backed up the store before testing (`scratchpad/qa-r3/store-before/`), and the site- and page-settings files before the settings run.

**Isolation.**
- Every run used its own `browser.newContext()` at 1440×1000: headless Chrome through `playwright-core`, runner `scratchpad/qa-r3/run.mjs`.
- Fixtures were prefixed "QA r3", created through the API or the UI, and deleted in each script's `finally` block.
- `/api/deploy` was aborted in every script, and stubbed to 503 in `publication.js`.
- I never clicked Publish site → Publish by hand.
- Every direct `POST /api/cms/publish` named `article-categories` or `authors`, and each was sent only after the script confirmed that queue held only its own fixture.
- `publication.js` was re-run through the sanctioned runner after I confirmed the article-categories queue was empty. It rewrites the UI publish to `{collectionId:"article-categories"}`.
- A UX reviewer ("UX r3 …" fixtures) shared the store throughout.

**Scripts** (all in `docs/reviews/cms-workflow-audit/round-2/browser/`):

| Kind | Scripts |
| --- | --- |
| New | `r3-references.js`, `r3-probe-revert-queued.js`, `r3-probe-settings-revert.js`, `r3-probe-misc.js`, `r3-probe-required-data.js`, `r3-probe-export.js`, `r3-queue.js` |
| Copies of the `final-*` scripts, fixtures renamed, with new steps | `r3-authoring.js`, `r3-organization.js`, `r3-media.js`, `r3-publishing.js`, `r3-import-export.js`, `r3-settings.js`, `r3-paste.js` |
| Re-run | `never-dirty`, `autosave`, `status-validation`, `switch-integrity`, `reference-replace`, `reference-slug`, `bulk-refusal`, `async-races`, `unpublish`, `publication`, `keyboard-flows` |

**What the copies add.**
- `r3-authoring.js`: explicit-save Duplicate, and F11 reload / close / two tabs.
- `r3-organization.js`: the refusal links.
- `r3-media.js`: the N5 announcement.
- `r3-publishing.js`: the draft check uses a fixture rather than a seeded FAQ, plus F10, a 503 on Queue, revert from Queued, and Unpublish of a referenced record.
- `r3-import-export.js`: aliases, required markers, Untitled, and unknown or by-name references.
- `r3-settings.js`: revert from Queued, N6, and a redirect with no code.

**Evidence.** Logs, screenshots and CSVs are in `output/playwright/cms-audit-r2/review-functional-r3/`.

| Log | PASS | FAIL |
| --- | --- | --- |
| r3-authoring | 56 | 1 (N7) |
| r3-references | 28 | 0 |
| r3-organization | 33 | 1 (N12) |
| r3-media | 34 | 0 |
| r3-publishing | 27 | 3 (F10, N8, N9) |
| r3-import-export | 28 | 0 |
| r3-settings | 43 | 1 (N11) |
| r3-paste | 6 | 0 |
| r3-probe-revert-queued / -settings-revert | 0 | 1 + 1 (N8) |
| r3-probe-misc | 2 | 2 (N7, N13) |
| r3-probe-required-data | 0 | 2 (N10) |
| rerun: autosave | 29 | 0 |
| rerun: keyboard-flows | 14 | 0 |
| rerun: publication | 9 | 0 |
| rerun: reference-slug | 9 | 0 |
| rerun: switch-integrity | 9 | 0 |
| rerun: async-races | 7 | 0 |
| rerun: bulk-refusal | 5 | 0 |
| rerun: never-dirty | 4 | 0 |
| rerun: reference-replace | 4 | 0 |
| rerun: unpublish | 3 | 0 |
| rerun: status-validation | 3 checks passed, then threw | script artifact, see below |

`status-validation` threw on its last content check because of the script, not the app. Its `End` keypress went to the end of a *wrapped line* in a long seeded excerpt, so the typed text landed mid-string. Everything the script is about held: the banner, "Saved", no retry promise, and status `not_published` (`debug-status-validation-debug.log`).

**Repository checks** (run once):

| Command | Result | Log |
| --- | --- | --- |
| `npm test` | 568 tests, 0 failures | `npm-test.log` |
| `npm run typecheck` | exit 0; astro check 0 errors | `typecheck.log` |
| `npm run lint` | exit 0 | `lint.log` |

## Previous findings: status

| ID | Sev | Status | Evidence |
| --- | --- | --- | --- |
| **N2** | P2 | **Fixed** | Detail below the table. |
| N1 | P3 | **Fixed** | A refused queue shows inline errors on all 5 fields, including "Author is required.". The Author combobox has `aria-invalid="true"`, and its `aria-describedby` reads the error. Choosing an author clears it (`r3-references.log`, `r3-ref-n1-author-inline.png`). The F6 residue is fixed with it. |
| N3 | P3 | **Fixed** (delete) | Editor: "Used by 2 articles — their author will show as unavailable. This record will be deleted…". Bulk, with 1 referenced of 2 selected: the same line (`r3-ref-bulk-delete.png`). **Residue:** Unpublish has no equivalent (N9). |
| N4 | P3 | **Fixed** | "Row 2 · Author “nobody-by-this-slug” matches no author." and "Category “Guides” matches no category by its stored value. Use “guides”.". Import is disabled (`r3-io-alias-references.png`). |
| N5 | P3 | **Fixed** | Image, file and video refusals are all `role="alert"` and are linked by `aria-describedby` (`r3-media.log`; `asset-tile.tsx:147-160`). |
| N6 | P3 | **Fixed for chosen codes** | 301 stores `permanent:true`; 302 stores `false`, and the public `/api/content/redirects` agrees. The editor has no toggle and the table has no Permanent column. **Residue:** a redirect saved without a code (N11). |
| F10 residue | P3 | **Still open. I judge it P3.** | A fixture category's public `modifiedAt` moved from 01:45:40Z to 01:45:42Z on a private draft save, and to 01:45:52Z after Revert (`r3-publishing.log`). Severity is below the table. |
| F11 residue | P3 | **Fixed for reload and close; regressed elsewhere** | New → reload: 404. New → close tab → next start: 404 (`r3-authoring.log`). The fix introduced **N7**. |

**N2 evidence** (`r3-references.log`, `rerun-reference-slug.log`, `r3-ref-slug-refused.png`, `r3-ref-live-slug-refused.png`, `r3-ref-revert-refused.png`):

- **Never-live author with 2 articles.**
  - The slug field says "Used by 2 articles — the slug can't change while they point at it." and lists both. Each name opens the article.
  - Fixing a typo in the name keeps the slug.
  - A hand edit of the slug is refused inline, naming both articles, with `aria-invalid`. The stored slug does not move.
  - A Bio edit typed meanwhile is held. Back asks "Changes not saved…". Restoring the slug saves the Bio.
- **API.** `PUT` returns `validation` with the same message and names.
- **Live category.** The slug edit is refused, and the live-URL warning is also shown.
- **Revert to live that would move a referenced draft slug.** It is refused and explained ("Not saved: Slug … is used by 1 article…"), and the article keeps a valid category.
- **Products used by a testimonial and a review.** The slug move is refused, and the note says "Used by 1 testimonial and 1 product review".
- **Nit:** the API message names only the first referencing collection ("used by 1 testimonial"), because `references.ts:48-58` throws on the first field with uses.
- **Mock adapter:** checked from code only (`mock-adapter.ts:132`); the frozen build is REST.

**F10 severity.** A private draft save changes the public `modifiedAt`, and Revert does not restore it.
- **Where it goes:** `toArticle` maps it to `updatedAt` (`packages/content/src/mappers.ts:128`), which becomes BlogPosting `dateModified` and sitemap `<lastmod>` (`apps/web/src/page-meta/builders.ts:285,296,316`).
- **Effect:** the next rebuild publishes the timing of unpublished edits in structured data and the sitemap.
- **Severity:** no content leaks, so it stays P3. It is more than cosmetic, though, and it costs 4(a) half a point.
- **Cause:** `collection-engine.ts:73-74` spreads the working record's `modifiedAt` into the live view.

## New findings

### N7 (P2, area 1): a second CMS tab deletes the untouched New record open in the first

- **Repro:**
  1. In tab A, click New Article.
  2. Before typing, open the CMS in tab B, or reload any other CMS tab.
  3. Tab A's record now returns 404.
  4. Type a title and body in tab A. The editor shows "Couldn't save: That record no longer exists. It may have been deleted elsewhere. Your changes are kept here and will be retried." with a Retry button.
  5. Retry fails the same way, every time. Back offers only Cancel or Discard, and no record holds the typed text.
- **Evidence:** `r3-authoring.log`, `r3-probe-misc.log`, `r3-authoring-two-tab-new.png`.
- **Cause:**
  - The F11 key `three-acts:cms-untouched-new:v1` is in `localStorage`, which every tab shares (`record-session.ts:161-191, 237-242`).
  - Every controller start runs `discardAbandonedNew` (`controller.ts:147`). That deletes the remembered record when `modifiedAt` is unchanged (`record-session.ts:556-568`), even though another tab still has it open.
  - The not-found copy promises an automatic retry that can never succeed (`save-state.ts:118`, `errors.ts:15`).
- **Not capped as data loss:** no stored content is lost, the failure shows within about a second of typing, and leaving asks first. It is still a P2: it blocks the core create path, and it misleads.
- **Fix:**
  1. Make the claim per tab: `sessionStorage`, or a tab id plus `navigator.locks` or a `BroadcastChannel` liveness check. Clean up only records no live tab claims.
  2. Or delete from the leaving tab on `pagehide` (`fetch` with `keepalive`).
  3. For `not_found`, drop "will be retried". Offer "Save as a new item" or copy-out.
  4. Add a two-tab test.

### N8 (P2, areas 4 and 6): Revert to live from "Queued" leaves the item queued

- **Repro, record editor:**
  1. Promote a fixture category.
  2. Edit its description (draft), then Queue to publish.
  3. Click Revert to live version → Revert to live.
- **Record editor result:**
  - Three PUTs: queued (the queue); draft plus live values (the revert, 200); then **queued_to_publish again** (an autosave).
  - The server ends `queued_to_publish`, with live values.
  - The header still says "Queued — the live site updates at the next publish".
  - The next edit also stays queued, so it goes live at the next Publish site, with no explicit queue action.
  - Evidence: `r3-probe-revert-queued.log`, `r3-probe-revert-queued-plain.png`, `r3-publishing.log`.
- **Site settings result:**
  - The server ends `published`, but the panel keeps "Unsaved changes · Queued — the live site updates at the next publish" until reload.
  - Save would re-queue, and leaving asks to discard.
  - Evidence: `r3-probe-settings-revert.log`, `r3-probe-settings-revert-queued.png`.
- **Cause:** `mergeRecordResponse` keeps `current.publishStatus` whenever it differs from `start.publishStatus` (`merge-record-response.ts:11`). Revert sends a `start` carrying "draft", while the local draft still carries "queued_to_publish", so the stale status is treated as a user edit. Call sites: `record-session.ts:479` (revert at 731-748) and `use-settings-record.ts:206,212,237-243`.
- **Why the tests miss it:** `record-session.test.ts:123` reverts only from a draft.
- **Fix:**
  1. When a save itself sets the status (`options.status` / `nextStatus`), take `saved.publishStatus`, or set the local draft's status before sending.
  2. Add revert-from-queued tests for records and settings.

### N9 (P3, area 3): unpublishing a record others reference gives no reference warning

- **Repro:** unpublish a live category that an article uses.
- **Result:** the dialog shows only the generic copy (`record-editor.tsx:280-283`). After the next rebuild, the article's category, or an author byline, silently disappears from the site.
- **Fix:** reuse `describeDeleteImpact` (`reference-uses.ts:174-187`) in the editor and bulk Unpublish dialogs.
- **Evidence:** `r3-publishing.log`.

### N10 (P3, areas 1 and 6): required fields are not enforced in explicit-save ("data") collections

- **Repro:**
  1. Open a discount code, clear Code (required), and press ⌘S. The editor says "Saved", the stored code is `""`, and there is no inline error.
  2. A redirect `PUT` with an empty Target URL (required) is accepted.
  3. A product review saves without its required Product.
- **Evidence:** `r3-probe-required-data.log`, `r3-probe-misc.log`, `r3-probe-required-discount.png`.
- **Cause:** `service.ts:329-331` enforces `required` only for `published`/`queued_to_publish`. All 874 records in data collections are `not_published`, so required is never checked there. The mock adapter does the same (`mock-adapter.ts:363-366`).
- **Fix:** for collections without a publish workflow, enforce required on save with field errors. Keep incomplete drafts only for publish-workflow collections.

### N11 (P3, area 6): a redirect saved without choosing a code contradicts itself (N6 residue)

- **Repro:** New redirect: the code shows "Select…". Fill only Source and Target, then Save.
- **Result:** stored `statusCode:""`, `permanent:false`, and an empty Code cell. Public `/api/content/redirects` serves it as `301`, `permanent:true` (`redirects.ts` `statusCodeFrom`).
- **Fix:** default `statusCode` to "301" (`createDefaults`), or make it required, and compute `permanent` from the effective code.
- **Evidence:** `r3-settings.log`.

### N12 (P3, area 2): a refused name in the bulk banner opens the item, but not the refusal

- **Repro:** bulk-queue a valid category and one without a slug, then click the refused name.
- **Result:** the editor opens with "Saved · Not on the live site". There is no inline error, no `aria-invalid`, and the banner is gone (`cms-workspace.tsx:556-566` only opens the item).
- **Fix:** carry the item's refused fields into the opened session's field errors or status issue.
- **Evidence:** `r3-organization.log`, `r3-org-refusal-link-opened.png`.

### N13 (P3, area 1): an empty slug is labelled "Generated from the title"

- **Repro:** create a record with a title and an empty slug. Slugs are not required on an API or CSV create, and the import preview gives only the generic "needs required content".
- **Result:** the editor shows an empty Slug with "Generated from the title — edit to override.". Nothing is generated until the title is edited, and Queue is refused.
- **Cause:** `isSlugLinked` treats an empty slug as linked (`slug.ts:25-31`); the hint is at `field-control.tsx:418`.
- **Fix:** fill the slug on open or import when it is empty, or show the hint only when the slug equals `slugify(title)`.
- **Evidence:** `r3-probe-misc.log`.

### Not findings

- **Explicit-save Duplicate with an unsaved edit** asks "Discard unsaved changes?" with Cancel or Discard. Discard duplicates the saved version. There is no "Save and duplicate", but nothing is lost silently (`r3-authoring.log`, `rerun-switch-integrity.log`).
- **A 503 on Queue to publish** reads "Can't queue to publish yet — The API is unavailable right now. Try again shortly.". It uses the same lead-in as a validation refusal and has no Retry button. Clicking Queue again works.
- **Paste** turned a nested list into two items separated by a blank line (`r3-paste.log`). The previous review accepted the same behaviour.
- **Import by name.** A reference given by name is blocked with the slug to use, not mapped automatically. Webflow maps names. This is friction, but it is clear and safe.

## Scores

Scale: 0, 1, 1.5 or 2. Each defect is scored against the criterion it affects most. No hard cap applies: N7 and N8 lose no stored content, and neither blocks accessibility.

### Area 1: Authoring & recovery — 8.0

| Criterion | Score | Evidence |
| --- | --- | --- |
| (a) create/edit/duplicate/delete | 2 | See below. |
| (b) long-form rich text | 2 | See below. |
| (c) required/unique/typed validation | 1.5 | Publish-workflow collections: 5/5 inline errors with `aria-invalid`. A duplicate slug is inline, with no Retry and 1 PUT in 8 s; it recovers, and the edit made meanwhile is saved. Import rejects a bad date, boolean or number. **N10:** required is not enforced in data collections. |
| (d) work protection | 1 | Re-runs: autosave 29/29, switch-integrity 9/9, async-races 7/7. Mine: offline keystrokes are kept and Retry persists them; a conflict pauses autosave and offers Reload latest; Back and a sidebar switch flush a pending edit; reload fires `beforeunload`. **N7:** another tab deletes the open New record, and nothing typed there can be saved. |
| (e) save-state clarity and keyboard save | 1.5 | Saved / Not saved / Couldn't save + Retry / Not saved — changed elsewhere / Unsaved changes. ⌘S PUTs within 4 ms; it also works in explicit-save collections. **Limitation:** for a deleted record, "will be retried" plus a Retry that can never succeed (N7). |

**1(a) evidence** (`r3-authoring.log`, `r3-pub-delete-live.png`):
- **Create:** New focuses Title; the slug follows as you type ("…-cafe-and-co") with the hint; a hand-edited slug detaches.
- **Duplicate:** a pending edit is saved to the original, and the copy (`-copy`, unpublished, same rich body) includes it.
- **Delete:** never-live, live (warning plus Unpublish pointer) and referenced (N3) are all correct.
- **F11:** reload and close are fixed.

**1(b) evidence** (`r3-authoring.log`, `r3-paste.log`, `r3-io-imported-editor.png`):
- ⌘B, ⌘I and ⌘E; toolbar H2; typed `###`; lists and quote.
- The link popover rejects `javascript:`, and a bare domain becomes `https://`.
- Formatting survives a reload, and opening writes nothing.
- Paste drops script, table, styles and unsafe links; H1/H4 are mapped; a pasted image is refused.
- Never-dirty: 107 records opened, 0 writes.

### Area 2: Organization & bulk — 9.5

| Criterion | Score | Evidence |
| --- | --- | --- |
| (a) navigation and legibility | 2 | Status glyphs and Live markers match the API (3/5 and 2/5); 19 truncated titles expose a `title`; FAQ topic and product availability show labels; references show names (`r3-org-live-marker.png`). |
| (b) search and no-results recovery | 2 | Title search; "Maya Rosenberg" finds all 4 of her articles; "Case studies" finds all 4; no-results text plus Clear (`r3-org-no-results.png`). |
| (c) status filtering | 2 | 29, 5, 5 and 3 rows equal the API per status. |
| (d) sorting | 2 | Collated A–Z and Z–A; created and modified order equal the API; filter and sort combine. |
| (e) bulk | 1.5 | Named refusal plus "Queue the 3 others", with nothing partly queued. Unpublish counts only live items. Delete warns about live items and references. The names open their item (`keyboard-flows` UXF-16). **N12:** the opened item does not show the refused field. |

### Area 3: Media & relationships — 9.5

| Criterion | Score | Evidence |
| --- | --- | --- |
| (a) typed image/file/video | 2 | PDF→image, TXT→file and PNG→video are refused, announced (N5) and store nothing. The SVG cover loads; the PDF and MP4 persist with Open and Play links (`r3-media.log`). |
| (b) alt text and gallery order | 2 | Per-image alt; ArrowDown moves an image and focus follows; drag reorders; the stored order and alt text match and survive a reload (`r3-media-gallery.png`). |
| (c) human-readable references | 2 | Author and Category picked by name; tables show names; Product pickers on reviews and testimonials, with the product name in the table. |
| (d) unknown/missing references | 1.5 | N2, N3 and N4 are fixed (above). Unknown values: a table marker, "(unavailable)", no write on open, and replacement by name stores the slug. **N9:** Unpublish has no reference warning. |
| (e) tags as tokens | 2 | Dedupe with "Already added"; paste splits; the remove button, Backspace and blur commit all work; tokens persist after reload. |

### Area 4: Publishing safety & clarity — 8.5

| Criterion | Score | Evidence |
| --- | --- | --- |
| (a) live snapshot kept by drafts and autosave | 1.5 | A draft never reaches the public route, which reports `published` (fixture category; `r3-publishing.log`). **Limitation:** F10 `modifiedAt` reaches `dateModified` and `lastmod`. |
| (b) queue validation parity | 2 | Editor, bulk and API refusals agree, with inline errors on every field, references included (N1). |
| (c) contextual primary action per status | 2 | All 6 states are correct: never published, queued without live, published clean, draft with live, queued with live, and unpublished (`r3-publishing.log`). |
| (d) progress, failure and retry | 2 | `publication.js` 9/9: the review lists the queue; Cancel sends nothing; a 503 deploy offers "Retry site rebuild" with its scope stated; the retry promotes nothing new (`r3-rerun-publish-failure-retry.png`). A 503 on Queue is reported, queues nothing, and succeeds on a second click (`r3-pub-queue-503.png`). Review groups equal the API queue (`r3-pub-review-dialog.png`). |
| (e) unpublish vs draft; revert | 1 | Move to draft keeps the snapshot. Unpublish keeps the values and drops the snapshot. Revert from a draft restores text, textarea and image JSON. **N8 (P2):** Revert from Queued leaves the record queued, and later edits ride the queue. |

### Area 5: Import/export — 10.0

| Criterion | Score | Evidence |
| --- | --- | --- |
| (a) CSV parse and map | 2 | "Name" maps to Title. Required fields are marked visibly (`*`) and by name ("(required to publish)"). Quoted commas, doubled quotes, CRLF and multiline cells all parse. |
| (b) valid-import feedback | 2 | "Creates N new unpublished records…"; "1 row has no Title and will import as “Untitled”"; an unmapped title gets its own warning; reading time is computed. |
| (c) row-level failure clarity | 2 | Row and field for a bad number, an in-file duplicate, an existing slug, a bad date and a bad boolean. Unknown references are flagged, and a reference given by name gets the slug to use. Import is disabled until fixed (`r3-io-row-errors.png`, `r3-io-alias-references.png`). |
| (d) selection and full export | 2 | Export view gives exactly 13 of 13 filtered rows; a selected export gives exactly 2 with the bodies verbatim. |
| (e) round trip including rich text | 2 | The imported body equals the CSV cell, and the editor renders H2, H3, bold, italic, code, both lists, the quote and the link, with no write on open. Export → re-import keeps body, excerpt, tags, date, references, flag and reading time identical. |

### Area 6: Settings & SEO — 9.0

| Criterion | Score | Evidence |
| --- | --- | --- |
| (a) site settings, including redirects | 1 | Save keeps `draft` and the public value stays live. ⌘S works from outside the panel. Queue, Move to draft and Revert from a draft all work. Redirect create, edit and delete work; a duplicate source is refused; N6 holds for chosen codes. **Limitations:** N8 in settings (stale "Queued · Unsaved changes" after Revert from Queued, and Save re-queues); N11 (no code); N10 (required redirect fields not enforced). |
| (b) page selection, edit and save | 2 | Terms: Save makes a draft and the public route is unchanged; Queue; Move to draft; Revert; ⌘S with focus on the page list; the list shows "Terms LIVE, Draft, live version on the site" (`r3-settings-page-draft.png`). |
| (c) SEO previews and fallbacks | 2 | An empty meta title falls back to the page name in the preview and the placeholder; the search and social previews follow the title. |
| (d) structured metadata validation | 2 | `@type` is required in both views; invalid JSON blocks Save and ⌘S with no write; `@graph` is accepted. |
| (e) navigation safety and legibility | 2 | Guards on leaving the site screen and on switching page (Cancel keeps the edit); `beforeunload` on reload, and nothing is stored. |

### Totals

| Area | Score |
| --- | --- |
| 1 Authoring & recovery | 8.0 |
| 2 Organization & bulk | 9.5 |
| 3 Media & relationships | 9.5 |
| 4 Publishing safety & clarity | 8.5 |
| 5 Import/export | 10.0 |
| 6 Settings & SEO | 9.0 |
| **Mean (areas 1–6)** | **9.08** |

**Fail:** areas 1 and 4 are below 9.0, and two P2s are open (N7, N8).

## What I could not verify

- **Promoting page-settings.** Its queue held Careers and Refunds.
- **Live articles.** The articles queue held others, so I could not:
  - check guidance when a slug is held only by an article's live snapshot;
  - show N9's effect on the rendered site.
- **A real deploy or rebuild, or an Astro build against the API.**
- **N2 on the mock adapter.** Checked from code and unit tests only.
- **Real video playback.**
- **Hosted Supabase.**
- **Narrow, 200%-zoom and reduced-motion runs.** These belong to the UX reviewer.
- **Re-runs of `publish-actions.js`, `settings-publish.js` and `settings-races.js`.** They edit shared seeded records.
- **Page-settings Revert from Queued.** Not run separately. It shares `use-settings-record.ts` with site settings, so N8 very likely applies.

## Cleanup

- **Fixtures.** Every "QA r3" fixture was deleted. The final sweep found no QA or empty-titled records, and the queues are identical to the start (`post-r3-queue.log`).
- **Uploads.** I deleted 11 of my upload files. None was referenced.
- **Records I edited and restored.**
  - Site settings were in a draft state when I started, probably from the other reviewer. My run reverted them to live mid-test. I restored the values, live snapshot and status.
  - The Terms page: values, live snapshot and status restored.
- **Unavoidable residue:** the `modifiedAt` of those two records moved.
- **Not mine:** two seeded articles (`article-cms-customers`, `article-design-field`) changed `modifiedAt` at 03:33 and 03:36, outside my scripts.
