# Round 2: interface review (areas 7 and 8)

Independent visual-design and accessibility review, written 6 November 2026. The reviewer did not build any slice. The rubric is the one in [contract.md](contract.md), applied as written, including **Scoring hardening**. Webflow comparisons rely on the documented flow ([benchmark.md](../benchmark.md), W1–W10); no live Webflow session was run.

## Verdict

| Area | Score | Pass bar |
| --- | --- | --- |
| 7. Visual design and craft | **6.5 / 10** | 9.0: **fail** |
| 8. Interaction UX and accessibility | **6.0 / 10** | 9.0: **fail** |

- **Open defects:** 0 P1, **7 P2**, 21 P3.
- **Pass condition:** contract.md also requires zero open P2, so neither area can pass until UX-01 to UX-07 are fixed.
- **Cap rule:** no reproducible accessibility *blocker* was found, so the 6.0 cap rule does not apply.

### What works
- Contextual publish actions for each status.
- The Revert dialog and the Publish site review dialog.
- Save, failure and retry states.
- The no-results recovery.
- The formatting toolbar: pressed states, tooltips that show shortcuts, and arrow-key roving.
- The link popover: Cmd/Ctrl+K, Escape restores the selection, and unsafe URLs are refused.
- Focus trapping in dialogs, and focus return on Escape.

### Why the areas fail
- Focus management is systemically broken: focus drops to `<body>` after almost every state-changing action.
- "New Article" is not in the Tab order.
- Queue validation names only one missing field at a time.
- Slugs are not generated from the title.
- The Draft/Unpublished terms are the inverse of Webflow's.
- The Publish site count badge fails contrast on every screen.
- On 390 px and 200% zoom, pinned chrome leaves little room for writing.

## Method and environment

- **Servers:** REST CMS at http://localhost:5194 (Vite dev) against the API at :5195, using the file store.
- **Switch to 5196:** partway through, the orchestrator moved review traffic to http://localhost:5196, a frozen production build of the same state.
  - On 5194: `desk-01` to `desk-42` and `mob-01` to `mob-03`.
  - On 5196: everything from `desk-43`, plus all `mob-1x`/`mob-2x`, `zoom-*`, `kb-*`, axe and motion results.
  - No HMR reload was observed during any 5194 run, and no result looked disturbed.
  - The focus-loss pattern found on 5194 (Revert) was reproduced on 5196 (Delete, Queue, New, open record, Back to table).
- **Browser:** every run used its own isolated Playwright context in Chromium on macOS.
- **Viewports:**
  - 1440×1000;
  - 390×844 with touch and `isMobile`;
  - 200% zoom, emulated as a 720×500 CSS viewport at deviceScaleFactor 2.
- **Fixtures:** all records were prefixed "UX review" and deleted afterwards through the UI or API (the Articles count is back to 40).
  - I edited one seed article, "Inside the Customers collection", to reach the published-after-edit state, then restored it twice with **Revert to live**. Its header reads "Live site is up to date".
  - **Publish site → Publish** was never clicked.
- **Screenshots:** `output/playwright/cms-audit-r2/review-ux/`. Every evidence path below is relative to that folder.

## Findings

Legend: **P1** = blocked task or accessibility blocker. **P2** = material friction or a defect on a core path. **P3** = polish.

| ID | Sev | Finding | Repro | Evidence | Fix recommendation |
| --- | --- | --- | --- | --- | --- |
| UX-01 | **P2** | **Focus is not managed after state-changing actions.** `document.activeElement` becomes `<body>` after: New Article; Enter on a grid row; Queue to publish (both success and refusal); Revert to live (confirm); Delete (confirm); Back to table; cover upload. From `<body>`, reaching Title takes **53 Tabs** after New Article and **54** after opening from the grid: the path runs through the top bar, the collection list and ~44 record-list buttons. After a dialog confirm, the next Tab starts at the top-bar "CMS" button. Nothing is trapped, but keyboard and screen-reader users lose their place on every core step. | Log in, Tab ×18 to Search, ArrowRight ×4, Enter on New Article, then check `document.activeElement` | `kb-01-new-article-focus.png`, `kb-05-title-focus.png`, `kb-12-after-queue.png`, `kb-13-after-back.png`, `kb-14-queued.png`, `desk-30-after-revert.png`, `desk-45-after-delete.png` | Focus the Title input when a record is created, and the editor heading (`tabIndex=-1`) when one is opened. After a status action, move focus to the replacement control (the status menu trigger, or the header status). Give AlertDialogs whose trigger unmounts a `finalFocus` (the editor heading or the table). On Back to table, restore the grid's roving index and focus the record's row. Add a "Skip to editor" link. Owners: `RecordEditor` header and publish actions (`apps/cms/src/components/editor/record-editor.tsx`), plus the workspace navigation hook. |
| UX-02 | **P2** | **Collection actions are outside the Tab order.** Select, Export view, Import and **New Article** have `tabindex=-1` inside `toolbar "Articles actions"`; the Search input is its only Tab stop. Tab order: … Form Submissions → Search → Status → Sort → grid. The primary action is reachable only with ArrowRight from the end of the search text. A text input inside a toolbar conflicts with caret keys (APG advises against it). The Redirects actions toolbar has the same structure. | Trace 45 Tabs from login | Tab trace in this review's run log; `kb-01-new-article-focus.png` (reached by Search + ArrowRight ×4) | Move Search out of the toolbar, or put it last and make the action buttons ordinary Tab stops. Owner: the record-table toolbar in `apps/cms/src/components/workspace/`. |
| UX-03 | **P2** | **Queue validation reports one missing field at a time.** A new article with no cover and no Published at shows only "Cover image is required." Published at gets no message and no `aria-invalid`. Fixing the cover and queueing again then reveals "Published at is required", so the user goes round the fix-and-retry loop once per field. | New Article, fill title, slug, excerpt, body, author; leave cover and Published at empty; Queue | `mob-17-refused-queue.png`, `mob-19-refused-two-missing.png`, `desk-20-refused-queue.png`, `desk-21-show-field.png` | Return every blocking error. The banner should read "2 fields need attention: Cover image, Published at", with Show field moving to the first one. Mark every field invalid with its message. |
| UX-04 | **P2** | **The slug is not generated from the title.** It stays empty after typing a title, tabbing away and a 3 s autosave. It is required for Queue. Webflow fills the slug from Name for new items, so here the daily article task has an extra, error-prone typing step. | New Article, type a Title, Tab, wait 3 s, read Slug | `desk-10-new-article-empty.png`, `desk-17-slug.png` (typed by hand); probe result `slugAfterBlurAndAutosave: ""` | Derive the slug from the title while the slug is untouched and the record has never been live. Show "Generated from title · Edit". Keep the existing live-slug warning. |
| UX-05 | **P2** | **Status terms are the inverse of Webflow's.** Here "**Draft**" means *live, with unpublished changes*, while a new or never-live item is "**Unpublished**". Webflow uses Draft for not-live and "Changes in draft" for live items with edits. The table, the status filter and bulk actions show the bare words with no explanation; only the editor header explains them. An editor reading the table will think "Draft" articles are not on the site. Bulk "Save as draft" and the editor's "Move back to draft" also name the same move differently. | Open the Articles table; compare the Draft and Unpublished rows with their editor headers | `desk-02-articles.png`, `desk-31-status-filter.png`, `desk-25-draft-seed.png`, `desk-26-unpublished-seed.png`, `desk-10-new-article-empty.png`, `mob-21b-bulk-update-menu.png` | Rename the status for a live item with edits to "Changes in draft" (or "Live · edited"), and the status for a not-live item to "Draft" (or "Not published"). Add one-line descriptions to the filter options. Unify the bulk and editor verbs. |
| UX-06 | **P2** | **The Publish site count badge fails contrast:** white on #417bef, **3.95:1** at 12 px normal weight (AA needs 4.5:1). axe flags it as serious on 9 of 10 authenticated screens. The badge is `aria-hidden`, so the button's name is only "Publish site" and the queue count is not exposed to assistive technology. | Run axe-core 4.10.2 on any authenticated screen | axe summary below; `desk-02-articles.png` | Use a darker badge fill (e.g. `bg-black/25` on the accent) or accent-ink text reaching 4.5:1, and name the button "Publish site, 9 queued". |
| UX-07 | **P2** | **Pinned chrome leaves little writing room on small or zoomed viewports.** At 390×844, about 302 px of top chrome (top bar, collection picker, record header, tabs) and a 57 px footer stay pinned: **43%** of the screen, leaving ~485 px, or ~425 px with the refused banner. At 200% zoom (720×500 CSS px), **275 of 500 px** are pinned, leaving ~225 px. There, the sticky formatting toolbar and the link popover cover the text being linked. No horizontal scroll occurs (reflow passes). | Open any article at 390×844 or 720×500, focus Body and press Ctrl+K | `mob-11-toolbar.png`, `mob-17-refused-queue.png`, `zoom-03-editor.png`, `zoom-04-link-popover.png` | In editor mode below `lg`, or when `max-height < 700px`, let the top bar and collection picker scroll away. Collapse the record header to one line and move Duplicate/Delete into the header overflow menu instead of a pinned footer. |
| UX-08 | P3 | The formatting toolbar handles ArrowLeft/Right but **Home/End do nothing**. | Focus the toolbar, press End | run log: `End→ Heading 3` | Add Home/End to the roving handler. |
| UX-09 | P3 | Selecting a Select option with Enter, then pressing Tab within ~60 ms (during the 150 ms close transition), drops focus to `<body>`. At ≥150 ms focus returns to the trigger correctly. | Author: Enter, ArrowDown, Enter, then Tab at once | run log `tabAfter0ms/60ms: body`, `tabAfter150ms: Category` | Return focus synchronously on keyboard selection, or skip the exit transition for keyboard closes. |
| UX-10 | P3 | The link popover opens **over** the selected text it edits, hiding the selection at 1440 px. | Select "link target" in the first paragraph, press Ctrl+K | `desk-12-link-popover.png`, `zoom-04-link-popover.png` | Anchor to the bottom of the selection rect, with flip and collision padding. |
| UX-11 | P3 | The refused-queue banner stays visible after the cause is fixed: it still reads "Published at is required". | Queue with Published at empty, then set Published at | `desk-21b-after-fix.png` | Re-validate on field change, and clear or update the banner. |
| UX-12 | P3 | The save-failure message joins the server text and the guidance with no punctuation: "Simulated failure Your changes are kept here and will be retried." | Force a 500 on PUT and edit Excerpt | `desk-51-save-failed.png` | "Couldn't save: {message}. Your changes are kept here and will be retried." |
| UX-13 | P3 | The editor has two buttons named "Delete" (cover image and record) and a "Replace" button that names no object. | Article editor with a cover | `desk-13-cover-image.png` | `aria-label="Delete cover image"` / "Replace cover image", or a visible "Remove". |
| UX-14 | P3 | Tables show **raw enum values**: `in_stock`, `low_stock`, `out_of_stock`, `preorder`; `paid`, `shipped`, `fulfilled`. Editors show the labels ("Low stock", "Shipped", "Paid"). Totals are unformatted (`1878.3`) and prices have no currency. | Open the Products and Orders tables | `desk-03-products.png`, `desk-03-orders.png`, `desk-55-product-editor.png`, `desk-56-order-editor.png` | Render the registry option label in cells, and use `Intl.NumberFormat` with the currency. |
| UX-15 | P3 | Status is encoded differently on each surface. The table shows a dot and text. The editor's record-list pane shows **a coloured dot only**: no visible text, no tooltip, text only through `aria-describedby`. The page list shows an icon only. Orders show plain lowercase text. In forced-colors mode the list dots become identical. | Open any record; open Page settings | `desk-22-fixture-queued.png`, `desk-42-page-settings.png`, `desk-03-orders.png`, `desk-57-forced-colors.png` | One shared `StatusBadge`, with short visible text (or a tooltip) in compact lists. |
| UX-16 | P3 | The Page settings header "Home /" reads like a broken breadcrumb. The page URL preview shows `https://example.com/`, while slug previews use `threeacts.dev`. | Page settings → Home | `desk-42-page-settings.png`, `mob-26-page-settings.png` | Show "Home" with a path chip; build previews from the configured site URL. |
| UX-17 | P3 | Read-only and computed field icons (lock, calculator) sit top-aligned **outside** the input. They narrow it by ~18 px and sit 6–10 px above centre. | Reading time, Order number | `desk-15-tags-author-published.png`, `desk-16-reading-time.png`, `desk-56-order-editor.png` | Inset the icon in the field's trailing slot, vertically centred. |
| UX-18 | P3 | The disabled Save button is styled inconsistently: ghost grey in Site and Page settings, dimmed blue primary in the Redirect and Order editors. | Compare the headers | `desk-40-site-settings.png`, `desk-42-page-settings.png`, `desk-53-redirect-editor.png`, `desk-56-order-editor.png` | One disabled-primary treatment. |
| UX-19 | P3 | Modal dialogs and their backdrop have **no** enter/exit transition (opacity is 1 on the first frame), while selects and popovers use the 150 ms opacity+scale `cms-popup-motion`. The toast uses `transition-all`. | rAF sampling, Publish site dialog vs Status select | motion samples below | Apply `cms-popup-motion` to Dialog/AlertDialog popups with a backdrop fade; limit the toast to opacity and translate. |
| UX-20 | P3 | Sign-out is the email/avatar chip, with no visible "Sign out" text, and a single click signs out at once. On mobile it is an avatar icon only. | Click the email chip | `desk-54-after-signout-click.png`, `mob-02-articles.png` | An account menu containing "Sign out". |
| UX-21 | P3 | "New Article" saves an "Untitled" record immediately. Abandoned ones pile up as "Untitled · Unpublished" rows. | Click New Article, then leave | `desk-32-select-mode.png`, `kb-06-grid-row-focus.png` | Remove untouched empty drafts when the user leaves, or create the record on first edit. |
| UX-22 | P3 | Bulk selection mode drops the page's h1 (axe `page-has-heading-one`). At 390 px, "Cancel" wraps onto its own line after an orphan separator. | Select → pick rows | `mob-21-bulk-select.png`, `desk-33-select-two.png` | Keep the h1 ("Articles", plus a "2 selected" status), and drop the separator when the toolbar wraps. |
| UX-23 | P3 | Terminology: the Redirects grid is named "Redirect Rules table" under a "Redirects" heading. Sources have no leading `/` while targets do. | Site → Redirects | `desk-41-redirects.png`, `mob-25-redirects.png` | Name the grid "Redirects table" and normalise the path display. |
| UX-24 | P3 | The grid row focus ring has its sides clipped by the scroll container. On the first row, the top edge hides under the sticky header, so focus shows as a single line under the row. | Tab into the grid | `kb-06-grid-row-focus.png`, `kb-06b-grid-row-focus-mid.png` | Use an inset outline (`outline-offset:-2px`) plus a row background on `:focus-visible`. |
| UX-25 | P3 | Login uses the native browser validation bubble rather than the app's field-error style. | Submit an empty login | `desk-01b-login-empty-submit.png` | Use the Base UI Field validation messages. |
| UX-26 | P3 | Delete returns to the table with no confirmation message, and Export gives no feedback beyond the download. | Delete a record; Export selection | `desk-45-after-delete.png`, `desk-34-after-export.png` | Toasts: "Deleted '…'" and "Exported 2 articles". |
| UX-27 | P3 | The initial JS chunk is **709 kB raw / 220 kB gzip**, over Vite's 500 kB warning. TipTap (134 kB gzip) and the code editor (136 kB gzip) are correctly lazy-loaded. CSS is 41 kB / 8 kB. | `apps/cms/dist/assets` | sizes measured with `gzip -9` | Split the settings and page-settings routes, and the Base UI-heavy views, into route chunks. |
| UX-28 | P3 | Mobile toolbar touch targets are 32×32 px. That passes WCAG 2.5.8 (24 px) but is below the 44 px touch guideline; the toolbar wraps to two rows. | 390×844 editor | `mob-11-toolbar.png` | Use 40–44 px targets under `pointer: coarse`, or a single scrollable row. |

## Criterion scores and evidence

### Area 7: Visual design and craft (6.5 / 10)

| Criterion | Score | Evidence |
| --- | --- | --- |
| (a) Hierarchy and typography | **1.5** | **Strengths:** clear editor hierarchy (uppercase section labels, field label, help, control); a strong serif display on login; Preview headings and body scale well. (`desk-10-new-article-empty.png`, `desk-19-preview.png`, `desk-01-login.png`, `desk-25-draft-seed.png`) **Minor limitation:** page-level headers are weak. The h1 "Articles" is the same 14 px semibold as the nav, and Page settings' "Home /" reads as a broken breadcrumb (UX-16, `desk-42-page-settings.png`). |
| (b) Spacing, density, alignment, consistent content widths | **1.5** | **Strengths:** a consistent ~712 px content column in the article editor, Site settings, Page settings and the Redirect editor; a steady 8 px rhythm. (`desk-10…`, `desk-40-site-settings.png`, `desk-42-page-settings.png`, `desk-53-redirect-editor.png`) **Minor limitation:** the read-only/computed field icons are misaligned and narrow their fields (UX-17). |
| (c) Coherent controls and states, including the rich-text toolbar | **1** | **The toolbar is coherent:** pressed states, separators, disabled Undo/Redo, tooltips with shortcuts (`desk-11b-toolbar-closeup.png`, `desk-11c-toolbar-tooltip.png`, `kb-02-toolbar-focus.png`). **Material inconsistency elsewhere:** status uses four different encodings (UX-15); raw enum values appear in tables (UX-14); the disabled Save style varies (UX-18); the count badge fails contrast (UX-06). |
| (d) Responsive states at 390 px and 200% zoom | **1** | **Strengths:** no horizontal overflow on any screen (`scrollWidth == clientWidth` for the table, editor, preview, bulk view, Site, Redirects and Page settings, at both sizes); the sidebar becomes a select; the table drops to Name and Status; dialogs fit with internal scroll. (`mob-02…`, `mob-23-publish-review.png`, `zoom-02-table.png`, `zoom-06-publish-dialog.png`) **Material friction:** pinned chrome leaves 225–485 px for writing (UX-07). |
| (e) Purposeful, interruptible motion with reduced-motion handling | **1.5** | **Strengths:** popovers and selects animate opacity 0→1 and scale 0.98→1 over 150 ms with ease-out, using compositor-only properties; CSS transitions reverse mid-flight; `prefers-reduced-motion: reduce` sets every transition and animation to 0.01 ms (computed `1e-05s`, verified); the skeleton pulse is `motion-safe` only. **Minor limitation:** dialogs and the backdrop are unanimated and inconsistent with the popovers (UX-19). |

### Area 8: Interaction UX and accessibility (6.0 / 10)

| Criterion | Score | Evidence |
| --- | --- | --- |
| (a) Discoverable actions | **1.5** | **Strengths:** a contextual primary action for every status. Unpublished → **Queue to publish**; Draft → **Queue to publish ▾**, plus an inline "Revert to live version"; Queued and Published → status plus a "…" menu ("Move back to draft" / "Unpublish"). Also "Show field" on a refused queue, and tooltips on toolbar icons. (`desk-10…`, `desk-25-draft-seed.png`, `desk-23-queued-menu.png`, `desk-27b-published-menu.png`, `desk-20-refused-queue.png`) **Minor limitation:** sign-out is undiscoverable and fires on one click (UX-20). |
| (b) Keyboard, focus and overlays, including the toolbar and link popover | **1** | **Strengths:** toolbar arrow roving; Tab moves toolbar → Body → out, with no list-Tab trap; **Cmd/Ctrl+K** opens the popover with focus in the input; **Escape** returns to Body with the selection kept ("link"); Tab out of the popover closes it; dialogs trap focus and Escape returns focus to the trigger (Revert, Import, Publish site); menu Escape returns to "More publish options"; focus rings are visible on buttons and inputs. (`kb-02…`, `kb-03-link-popover-focus.png`) **Material friction:** focus is lost to `<body>` after core actions (UX-01); New Article is out of the Tab order (UX-02); Home/End are missing (UX-08); focus drops during the close transition (UX-09). |
| (c) Status, errors and recovery | **1** | **Strengths:** the save state reads Unsaved changes / Saved / **Couldn't save + Retry** in both the header and the banner, then "Saved" after the retry (`desk-51-save-failed.png`, `desk-52-after-retry.png`); a field-level error appears after Show field (`desk-21-show-field.png`); the no-results state offers "Clear search and filters" (`desk-50-no-results.png`); tag duplicates are refused with a status message. **Material friction:** only one blocking field is reported per attempt (UX-03); the banner goes stale (UX-11); the error copy is malformed (UX-12); Delete gives no confirmation (UX-26). |
| (d) Responsive task completion | **1.5** | **Strengths:** at 390×844 I created an article, formatted it with H2 and a list, set a link, added tags, chose an author by touch, previewed, hit a refused queue and found the field (`mob-10…` to `mob-20…`); bulk selection, Import, Publish review, Site, Redirects and Page settings all work at 390 px (`mob-21…` to `mob-26…`); the 200% editor, link popover and dialog work (`zoom-03…` to `zoom-07…`). **Minor limitation:** the cramped writing area (UX-07) and 32 px touch targets (UX-28) slow the task, but it completes. |
| (e) Clear terminology, low friction vs Webflow's documented flow | **1** | **Comparison:** Webflow (W1, W2) is New item → type (slug auto-filled, autosave) → preview → publish. Three Acts matches autosave, Preview, named references and tag tokens, and the publish review dialog explains the extra static-rebuild step well (`desk-43-publish-review.png`). **Material friction:** a manual slug (UX-04); inverted Draft/Unpublished terms (UX-05); queue errors one at a time (UX-03); "Untitled" orphans (UX-21); raw enum labels (UX-14). |

## axe-core summary

axe-core 4.10.2 (jsDelivr) via `addScriptTag` → `axe.run(document)`, at 1440×1000 on 5196.

| Screen | Violations (impact × nodes) | Incomplete |
| --- | --- | --- |
| Login | none | none |
| Articles table | color-contrast (serious) ×1 | none |
| Bulk selection | color-contrast ×1; page-has-heading-one (moderate) ×1 | none |
| Editor, Write | color-contrast ×1; label-title-only (serious) ×4 † | aria-toggle-field-name 1, color-contrast 1 |
| Editor, Preview | color-contrast ×1 | none |
| Publish site review dialog | color-contrast ×1 | aria-hidden-focus 22 ‡, color-contrast 1 |
| CSV Import dialog | color-contrast ×1 | aria-hidden-focus 8 ‡ |
| Site settings | color-contrast ×1; label-title-only ×1 † | aria-toggle-field-name 1, color-contrast 1 |
| Redirects | color-contrast ×1 | none |
| Page settings | color-contrast ×1; label-title-only ×4 † | color-contrast 1 |

- **The color-contrast hit is the same node on every screen:** the Publish site count `<span aria-hidden class="rounded-cms-sm bg-white/15">`, at 3.95:1 (UX-06).
- **† Assessed as a false positive.**
  - Each flagged input or textarea has `aria-labelledby` pointing to a visible `<label>` 712 px wide: Tags, Published at, SEO title, SEO description; and in Page settings, OG description, Search title, Search description, JSON-LD. Playwright resolves each by its accessible name.
  - Only the fields clipped below the fold of the editor's scroll container are flagged. Fields above the fold, with the same markup, pass. This matches axe treating clipped labels as not visible.
  - Recorded, not scored.
- **‡ Manual check: focus never escaped.** Base UI's focus guards and portal produce these "needs review" items. Tab/Shift+Tab cycled Cancel ↔ action inside the Revert alertdialog nine times.

## Motion measurements (reduced motion)

| Measurement | No preference | Reduce |
| --- | --- | --- |
| Status select popup (rAF-sampled) | opacity 0→1 and scale 0.98→1 over ~170 ms, ease-out | 1e-05 s |
| Buttons and list items | color/background transitions, 150 ms | 1e-05 s |
| Publish site dialog and backdrop | opacity 1 on the first frame (no transition defined in practice) | n/a |
| Close via Escape | instant removal | n/a |
| Save-state glyph | opacity/translate, 150 ms | 1e-05 s |
| Running `document.getAnimations()` at rest | none | none |

## Webflow ease-of-use comparison (daily article task)

Webflow's documented path (W1, W2, W4) is New item → type (slug filled from Name; autosave) → preview → publish or queue.

Three Acts as observed:
1. New Article.
2. Type the title.
3. **Type the slug by hand** (UX-04).
4. Write in the WYSIWYG body.
5. Upload a cover and add alt text.
6. Choose an author by name.
7. Add tags as tokens.
8. Set Published at.
9. Preview.
10. Queue. A refusal names one field per attempt (UX-03).
11. Publish site review.

The autosave, preview, rich text and named-reference steps now match Webflow. The extra slug step, the iterative validation and the inverted status words are friction Webflow does not have. The site-wide review step is justified and clearly explained.

For a keyboard-only editor, reaching the Title field takes ~76 keystrokes: 18 Tab, 4 Arrow, Enter, then 53 Tab (UX-01, UX-02).

## What I could not verify

- **Phone keyboard:** a real on-screen keyboard on a phone. UX-07's effect while typing is inferred from the measured pinned chrome.
- **Screen readers:** VoiceOver/NVDA speech output. Only the accessibility tree and ARIA were inspected through Playwright.
- **Other engines:** Firefox and Safari focus behaviour. Chromium keeps a sequential-focus starting point after the active element is removed, which softens UX-01 for sighted users, but `activeElement` is still `<body>`.
- **Native zoom:** true browser zoom. 200% was emulated with a 720×500 CSS viewport.
- **Publishing:** the Publish site → Publish outcome, rebuild progress and failure UI. Not clicked, per the instructions.
- **CSV import:** an import with a real file (the dialog was only opened and cancelled), and the exported CSV's contents (only the download, `articles-20261106-2335.csv`, was confirmed).
- **Bulk actions on shared data:** executing Update items, Delete or Unpublish.
- **Rich paste:** reduction to the supported subset, and the refusal of pasted images.
- **Light theme:** none exists; the CMS is dark-only (`color-scheme: dark` under both preferences). Forced-colors mode was checked once (`desk-57-forced-colors.png`). The active nav item can't be told apart there, which is covered under UX-15.
- **Webflow:** no live Designer session; the comparison is documentation-based, per benchmark.md.
