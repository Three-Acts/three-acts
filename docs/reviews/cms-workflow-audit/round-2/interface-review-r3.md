# Round 2: interface review r3 (areas 7 and 8)

Independent visual-design and accessibility review, 7 November 2026. The reviewer built no slice and wrote neither earlier review. The rubric is [contract.md](contract.md), areas 7 and 8, with the binding revisions and **Scoring hardening** applied. Webflow comparisons use the documented flow in [benchmark.md](../benchmark.md) (W1–W10) and [round-2/benchmark.md](benchmark.md); no live Webflow session was run.

## Verdict

| Area | Final review | r3 | Pass bar |
| --- | --- | --- | --- |
| 7. Visual design and craft | 7.0 | **8.0 / 10** | 9.0: **fail** |
| 8. Interaction UX and accessibility | 6.5 | **7.5 / 10** | 9.0: **fail** |

- **All four previous P2s are fixed** (UXF-01 to UXF-04). There are **0 open P1 and 0 open P2**.
- **Previous findings:**
  - Of UXF-01 to UXF-18, **14 are fixed and 4 are partly fixed** (UXF-06, UXF-13, UXF-16, UXF-18). Two of the fixed P2s leave P3 residue, logged as new findings: UXF-01 (→ UXR3-05) and UXF-03 (→ UXR3-06).
  - Of the four earlier partial items, UX-03 is now fixed. UX-01, UX-23 and UX-27 remain partly fixed.
- **New findings:** 0 P1, 0 P2, **12 P3**.
- **Why both areas still fail:** under the cap rule a P3 caps its criterion at 1.5, and only one of the ten criteria (7e, motion) is free of open findings. Reaching 9.0 needs at least three criteria per area at 2.
- **Hard cap (6.0):** not triggered. No data-loss, data-safety or accessibility-blocking defect was found.

## Method and environment

- **App:** frozen production build on http://localhost:5196 (`index-B4Uxqiei.js`), with the API on :5195 (a fresh seed shared with the functional reviewer).
- **Browser:** Playwright (playwright-core 1.64.1) driving the installed Chrome. Every run used its own new browser context.
- **Viewports:**
  - 1440×1000;
  - 390×844 with `isMobile`, `hasTouch` and DPR 2;
  - 200% zoom, emulated as 720×500 at DPR 2.
- **Media emulation:** `reducedMotion` set to `reduce` and to `no-preference`; `forcedColors: active`.
- **Fixtures (all prefixed "UX r3"):**
  - articles "Refused queue", "Long article" (28 paragraphs, 4 H2s) and "Keyboard article";
  - three CSV-imported articles;
  - the author "UX r3 Author".

  All were deleted through the UI: the 6 articles in one bulk Delete ("Deleted 6 articles"), then the author ("Deleted 'UX r3 Author'"). The three uploaded `ux-r3-cover.png` files are not listed in Media Library, so the UI has no record to delete; they may remain in asset storage.
- **Seeds touched:**
  - "Inside the Customers collection": the excerpt was edited, which made it Draft (live). It was then put back with **Revert to live**: the excerpt matches exactly and the status is Published again. Only `modifiedAt` changed.
  - Unpublish, Delete (live) and Revert dialogs on other seeds were opened and cancelled.
  - **Publish site → Publish was never clicked.**
- **Shared store:** the functional reviewer worked at the same time. Their "QA r3 …" fixtures came and went, and the Publish site count moved between 9 and 12. None of this affected what was observed.
- **Evidence:**
  - screenshots in `output/playwright/cms-audit-r2/review-ux-r3/` (141 files; every path below is relative to that folder);
  - the raw axe results, `axe-summary.json`;
  - the full run log, `run-log.txt`.
- **Not counted as defects:**
  - On macOS, End scrolls the page instead of moving the caret.
  - Native `datetime-local` segments ignored typed digits in headless Chrome, so the value was set with `fill`.

## Status of previous findings

### Final review: UXF-01 to UXF-18

| ID | Was | Status | Evidence (this review) |
| --- | --- | --- | --- |
| UXF-01 Compact header hides status, no Revert | P2 | **Fixed (P2 resolved).**<br>• At 390 and 720 px, More publish options now offers "Revert to live version" for Draft (live) and Queued (live) items.<br>• The title has its own row, up to two lines.<br>• A status glyph and the LIVE chip are visible.<br>**Residue:** the header shows the status only as a glyph, with no word → UXR3-05 (P3). | `mob-09-menu-draftlive.png`, `mob-09-menu-queuedlive.png`, `zoom-09-menu-draftlive.png`, `mob-08-header-draftlive.png`, `zoom-08-header-published.png` |
| UXF-02 Danger button contrast | P2 | **Fixed.** White on `rgb(180,68,47)` measures **5.51:1**. The Delete, Unpublish and bulk Delete dialogs have no axe contrast violation. | `desk-65-unpublish-dialog.png`, `desk-66-delete-live-dialog.png`, `desk-150-bulk-delete-dialog.png` |
| UXF-03 Preview not keyboard-scrollable | P2 | **Fixed (P2 resolved).**<br>• The Preview scroll viewport is focusable and shows a 2 px ring. PageDown and ArrowDown scroll it (scrollTop 0 → 778).<br>• axe no longer reports `scrollable-region-focusable`.<br>• At 200% zoom, PageDown scrolls the page.<br>**Residue:** a dead first Tab stop → UXR3-06 (P3). | `desk-83-preview-tab2-scrolled.png`, `zoom-83-preview-keys.png`, axe "Editor Preview (long)": clean |
| UXF-04 Mobile toolbar and link popover on long bodies | P2 | **Fixed.**<br>• The toolbar sticks directly under the 73 px pinned header (top 73) at 390 and at 720.<br>• Link opened from the toolbar puts the URL input in view: y=545 of 844 at 390, y=337 of 500 at 720.<br>• Applying the link works. | `mob-11-toolbar-far-down.png`, `mob-12-link-popover-far-down.png`, `zoom-12-link-popover-far-down.png` |
| UXF-05 Author unmarked; Show field order | P3 | **Fixed.**<br>• Author gets `aria-invalid`, a red border and "Author is required." in its description.<br>• Show field cycles Excerpt → Body (the text area, not the toolbar) → Browse files → Author → Published at, then wraps. | `desk-20-refused-queue.png`, `desk-22-author-error.png`, run log s03 |
| UXF-06 Focus drops to `<body>` | P3 | **Partly fixed.**<br>**Now correct:**<br>• Select mode → first row;<br>• Cancel → Select;<br>• bulk Dismiss → Update items;<br>• opening a redirect → its heading;<br>• Back from an abandoned new record → grid row;<br>• single Delete → next row.<br>**Still dropping to `<body>`:**<br>• Dismiss on the editor's refusal banner (desktop and compact);<br>• Back from the redirect editor;<br>• confirming bulk Delete. | run log s03, s12, s13, s14, s17, s27, s29 |
| UXF-07 Import mapping | P3 | **Fixed.** "Name" auto-maps to Title, required fields carry `*` with "(required to publish)", and duplicate slugs are named per row with Import disabled. | `desk-92-import-mapping.png`, `mob-93-import-duplicate-slugs.png` |
| UXF-08 Redirects table | P3 | **Fixed.** The Code column shows "308 Permanent" in full, and sources show as `/path`. | `desk-110-redirects.png` |
| UXF-09 Caret under the sticky toolbar | P3 | **Fixed.** After typing with the caret scrolled away, the caret sits just below the toolbar every time:<br>• desktop: caret top 214, toolbar bottom 206;<br>• 390: caret top 130, toolbar bottom 122;<br>• 720: caret top 122, toolbar bottom 114. | `desk-72-caret-after-type.png`, `mob-13-caret-typing.png`, `zoom-13-caret-typing.png` |
| UXF-10 Preview heading order | P3 | **Fixed.** The title is an h3 and body headings are h4s, under the editor's h2. | run log s07 |
| UXF-11 No skip link on the table | P3 | **Fixed.** "Skip to records" and "Skip to New Article" are the first two Tab stops; New Article is reached in 2 Tabs plus Enter (was 22). **New styling defect:** UXR3-07. | `kb-01-skip-records.png`, `kb-02-skip-new.png` |
| UXF-12 Invalid borders | P3 | **Fixed** on login, Excerpt, Body, Author and Published at. The cover drop zone keeps a neutral dashed border, but it has a message. | `desk-01b-login-empty.png`, `desk-20-refused-queue.png`, `desk-22-author-error.png` |
| UXF-13 Forced colours: active nav | P3 | **Partly fixed.** The active collection and top-nav item now get a Highlight fill. **Residue:** the selected tab and pressed toolbar buttons still look like the rest → UXR3-04. | `desk-130-forced-colors-table.png`, `desk-131-forced-colors-editor.png` |
| UXF-14 Search hidden in Select mode | P3 | **Fixed.** A "Search: UX r3 ×" chip stays next to "2 selected". | `desk-84-select-mode-search.png`, `mob-84-select-mode-search.png` |
| UXF-15 Settings header packing | P3 | **Fixed.**<br>• Desktop: a two-line header, the title with save state · live line · Revert, then the actions on the right.<br>• Compact: left-aligned rows. | `desk-07-site-settings.png`, `desk-120-page-settings.png`, `mob-102-site-settings.png`, `zoom-102-site-settings.png` |
| UXF-16 Bulk refusal: no way to open the item | P3 | **Partly fixed.** The item name is now a button that opens the record, and focus lands on its heading. **Residue:** the record opens with no banner and no inline errors, so the four named fields are no longer flagged. | `desk-88-bulk-refusal.png`, `desk-89-item-link-opened.png` |
| UXF-17 Alt text has no visible label | P3 | **Fixed.** A visible "Alt text" label sits above the input. | `desk-40-cover-alt.png`, `desk-42-tags.png` |
| UXF-18 Initial JS | P3 | **Partly fixed.** The preloaded JS is now **602 kB raw / 195 kB gzip** (was 629 / 202): `atoms` 244 / 81, main 234 / 73. TipTap and the code editor stay lazy. The `atoms` chunk is still preloaded on the login screen. | `curl` of the `index.html` modulepreloads + `gzip -9` |

### Earlier partial items

| ID | Status | Evidence |
| --- | --- | --- |
| UX-01 Focus after state changes | **Partly fixed.** The residue is listed under UXF-06 above and in UXR3-01. | — |
| UX-03 Queue validation one field at a time | **Fixed.** "5 fields need attention: Excerpt, Body, Cover image, Author, Published at", with each of the five marked inline (UXF-05). | `desk-20-refused-queue.png` |
| UX-23 Redirects naming and slashes | **Partly fixed.** The table is fixed, but the redirect editor still shows the source without its slash: the heading and the Source path input read "old/pricing/…", while the table shows "/old/pricing/…". | `desk-110-redirects.png`, `desk-111-redirect-editor.png` |
| UX-27 Initial JS size | **Partly fixed.** See UXF-18. | — |

## New findings

**Severity:** P1 = blocked task or accessibility blocker; P2 = material friction or a defect on a core path; P3 = polish.

| ID | Sev | Finding | Repro | Evidence | Fix |
| --- | --- | --- | --- | --- | --- |
| UXR3-01 | P3 | **Focus is lost after a media action.** After Browse files → choose a file, Replace cover image and Delete cover image, focus falls to `<body>`. The button that was used is unmounted when the card or drop zone swaps in. A keyboard user has to Tab again from the top of the page. | Editor → Tab to Browse files → Enter → pick a file → `document.activeElement` | run log s18 ("focus after upload body"), s20 | • After an upload or Replace, focus the new card's Alt text input.<br>• After Delete, focus "Browse files". |
| UXR3-02 | P3 | **The link popover hides which text is being linked.** Once focus moves to the URL input, the editor's selection highlight disappears, on desktop, at 390 and by keyboard (⌘K). No decoration marks the target range. | Select "docs" → ⌘K | `kb-11-link-popover.png`, `desk-71-link-popover-far-down.png`, `mob-12-link-popover-far-down.png` | Add a ProseMirror inline decoration (for example `bg-cms-accent/25`) over the stored range while the popover is open. |
| UXR3-03 | P3 | **On compact layouts, Show field can't cycle without scrolling back.** The refusal banner is not pinned. After the first Show field it sits at y=−3,715 (390 px) or y=−2,472 (720 px), so reaching the second field means scrolling all the way up. Inline errors do remain on every field. | 390 → an incomplete article → Queue → Show field → look for the banner | `mob-17-refused-queue.png`, `mob-17b-show-field-1.png`, `mob-17b-show-field-2.png` | On compact layouts, put a "Next issue (2 of 4)" control in the pinned header, or a small pinned issue bar, while the refusal is active. |
| UXR3-04 | P3 | **In forced colours, the selected tab and pressed toolbar buttons look like their neighbours.**<br>• Write and Preview, and pressed H2 against H3, differ only in `background-color`, which forced colours flattens to Canvas. Both get the same `outline: solid`.<br>• A Windows High Contrast user can't tell which view is open or which format is active. | Forced colours → editor, with the caret in a heading | `desk-133-forced-colors-toolbar-pressed.png`, run log s24 | Add a `forced-colors:` rule: `[aria-selected=true]` and `[aria-pressed=true]` get `background: Highlight; color: HighlightText`, or a 2 px underline. |
| UXR3-05 | P3 | **The compact header shows status only as a glyph.**<br>• At 390, and at 720 where there is room, a sighted user sees ✓, the pencil or the clock, plus LIVE, but no word. The live-state line ("Draft changes — live site unchanged") is screen-reader-only.<br>• Tapping the glyph shows nothing.<br>• The compact Page picker reads "Agencies (Draft)" and drops the LIVE information. | 390 → open any record → tap the status glyph | `mob-08-header-draftlive.png`, `zoom-08-header-published.png`, `mob-20-tap-status-glyph.png`, run log s28 | • Show the short label the mobile table already uses ("Draft", "Queued", "Published") next to the glyph when the width allows (≥ 600 px).<br>• Make the glyph a Popover trigger with the live-state line. |
| UXR3-06 | P3 | **Preview has a dead first Tab stop.**<br>• Desktop: Tab from the Preview tab lands on the tabpanel (`tabindex=0`). It shows the same full-pane 2 px ring as the scroll viewport, but PageDown and Space do nothing (scrollTop 0).<br>• Only a second Tab reaches the scrollable viewport, so the first ring looks broken. | Long article → Preview → Tab → PageDown | `desk-80-preview-focus.png`, `desk-81-preview-scrolled.png` (unchanged), `desk-83-preview-tab2-scrolled.png` | Give the panel `tabIndex={-1}` when it contains a focusable scroll viewport, or make the viewport the panel. |
| UXR3-07 | P3 | **Skip links render cramped.**<br>• `focus:not-sr-only` resets `px-3 py-2` to `padding: 0`. The link is 86×18 px at (8, 8), overlapping the logo and the "CMS" tab.<br>• It uses the browser's default `auto 1px` outline instead of the app's focus ring.<br>• This affects "Skip to records", "Skip to New Article" and "Skip to editor". | Log in → Tab | `kb-03-skip-link-closeup.png`, `kb-02-skip-new.png`, `kb-17-skip-editor.png`, `cms-workspace.tsx:75` | Use `focus:px-3 focus:py-2` (or apply the padding after `not-sr-only`) plus the shared `focusRing`. Position it in the top-bar gutter. |
| UXR3-08 | P3 | **Import completes silently.** After "Import 2 rows" the dialog closes and focus returns to Import. No toast appears in 3 s of polling; only the "45 records" status changes. Delete and Export both confirm with a toast. | Import → choose a CSV → Import N rows | `desk-93-after-import.png`, `desk-94-after-import-single.png`, run log s16 | Toast "Imported 2 articles — unpublished drafts", with a "Show" action that filters to them. |
| UXR3-09 | P3 | **A slug locked by references still looks editable.**<br>• The author's Slug input is a normal, editable field, while the note under it says "Used by 7 articles — the slug can't change while they point at it".<br>• The note is not in the input's `aria-describedby`, so screen readers don't hear it.<br>• Editing the slug triggers a "Not saved" alert banner. It is clear and recoverable, but avoidable. | Authors → Thandi Mokoena → Slug; or edit the UX r3 Author's slug | `desk-31-author-used-by.png`, `desk-35-referenced-slug-edit.png`, run log s05 (`aria-describedby` = "") | Render the slug read-only, with the lock icon used for other read-only fields, and add the usage note's id to `aria-describedby`. |
| UXR3-10 | P3 | **Compact landmark and heading gaps (real axe hits).**<br>• The mobile "Collection" picker sits outside every landmark (`region` ×2 at 390 and at 720).<br>• The compact editor view has no h1 (`page-has-heading-one`): the list pane that holds "Articles" is hidden. | 390 → table, then editor; run axe | `axe-summary.json` "Articles table (390)", "Editor compact header (390)" | • Wrap the picker in `<nav aria-label="CMS collections">`.<br>• Render the collection h1 visually hidden in compact editor view. |
| UXR3-11 | P3 | **Compact header touch targets are small.**<br>• On a 390 touch screen, the split chevron "More publish options" is **23×32** and touches the Queue button, so it fails WCAG 2.5.8 (24 px) by 1 px. "More actions" ⋮ is 27×32 and sits beside it, and Back is 32×32.<br>• The toolbar buttons are 40×40. | 390 → editor → measure | run log s31, `mob-08-header-draftlive.png` | Use at least 40×40 targets for header icon buttons on `pointer: coarse`, and at least 32 px for the chevron. |
| UXR3-12 | P3 | **Table titles truncate without recourse.**<br>• At 1440, the Articles Name column is 281 px. **11 of 20** visible titles end in "…", while Published and Modified take about 170 px each. There is no tooltip or `title`.<br>• Products truncates SKUs ("TA-SVC-TRAINI…").<br>• Copy is also inconsistent: the bulk dialog reads "Delete 6 records?", the toast "Deleted 6 articles"; the bulk refusal says "Excerpt is required; Cover image is required…", the editor "Excerpt, Body, …". | Articles table at 1440 | `desk-02-articles.png`, `desk-05-products.png`, `desk-150-bulk-delete-dialog.png`, `desk-88-bulk-refusal.png` | • Let Name take the remaining width (`minmax(18rem, 1fr)`), wrap to two lines as the list pane does, or add a tooltip on truncation.<br>• Use the collection noun and a single field-list format in all messages. |

## Scores and evidence

**Scoring rule** (as in the final review):
- An open P2 in a criterion caps it at **1**.
- Open P3 residue caps it at **1.5**.
- **2** needs complete direct evidence and no open finding in that criterion.

### Area 7: Visual design and craft — 8.0 / 10

| Criterion | Score | Evidence |
| --- | --- | --- |
| (a) Hierarchy and typography | **1.5** | **Strengths:**<br>• a clear editor hierarchy: section label, then label, help, control;<br>• a two-line record header (title, then save state · live line);<br>• strong preview typography (title h3, body h4, 14/24 body);<br>• the serif login (`desk-10-editor-draftlive.png`, `zoom-18-preview.png`, `desk-01-login.png`).<br>**Limitation (P3):** the page-level scale is still flat. The h1 "Articles" is 15 px/600, the record h2 14 px, and table cells and labels 12 px (run log s26). |
| (b) Spacing, density, alignment and content widths | **1.5** | **Strengths:**<br>• the same 710–711 px column in the article editor, Site and Page settings and the redirect editor (`desk-10…`, `desk-07…`, `desk-120…`, `desk-111…`);<br>• settings headers now match the record editor (UXF-15);<br>• the Redirects columns are fixed (UXF-08).<br>**P3:**<br>• table title truncation (UXR3-12);<br>• the initial JS of 602 / 195 kB (UXF-18). |
| (c) Coherent controls and states, including the rich-text toolbar | **1.5** | **Strengths:**<br>• the danger fill is 5.51:1 (UXF-02);<br>• invalid borders are consistent (UXF-12);<br>• the toolbar has coherent pressed states and separators;<br>• the Live chip and the status glyphs are unified across the table, list pane, editor and page list (`desk-02…`, `desk-120…`).<br>**P3:**<br>• the forced-colours selected and pressed states (UXR3-04);<br>• the unstyled skip links (UXR3-07);<br>• the selection hidden while linking (UXR3-02). |
| (d) Responsive states at 390 px and 200% zoom | **1.5** | **Strengths:**<br>• `scrollWidth` equals `clientWidth` on every screen at 390 and 720 (login, table, editor, preview, bulk, import, publish review, Site, Redirects, Page);<br>• the toolbar sticks under the header (UXF-04);<br>• the title has its own row and Revert is in the menu (UXF-01);<br>• dialogs fit (`mob-92…`, `mob-100…`).<br>**P3:**<br>• a glyph-only status (UXR3-05);<br>• touch targets of 23–32 px (UXR3-11). |
| (e) Purposeful, interruptible motion with reduced-motion handling | **2** | **rAF samples:**<br>• the Publish dialog fades 0 → 1 over about 165 ms (`opacity, scale 0.15s ease-out`), and exit reverses;<br>• **interrupted at 60 ms, it reverses from 0.34 without jumping**;<br>• the menu behaves the same.<br>**Reduced motion:** `reduce` gives `1e-05s`, so the dialog, menu and editor enter appear on the next frame.<br>**At rest:** `document.getAnimations()` is 0 (run log s23). |

### Area 8: Interaction UX and accessibility — 7.5 / 10

| Criterion | Score | Evidence |
| --- | --- | --- |
| (a) Discoverable actions | **1.5** | **One contextual primary action per state:**<br>• Unpublished → Queue;<br>• Draft (live) → Queue ▾ (Unpublish, Revert);<br>• Queued (live) → … (Move to draft, Unpublish, Revert);<br>• Published → … (Unpublish).<br>The same holds on compact (`desk-60…`, `mob-09-*`, `zoom-09-*`).<br>**Also present:** skip links, the bulk refusal item link, the account menu, and the "Used by N" list with links (`desk-31…`).<br>**P3:**<br>• the item link drops the errors (UXF-16 residue);<br>• the locked slug looks editable (UXR3-09). |
| (b) Keyboard, focus and overlays, including the toolbar and link popover | **1.5** | **The full keyboard task passed** (below).<br>• **Toolbar:** roving.<br>• **Link popover:** ⌘K, Enter applies, focus returns to Body; `javascript:` is refused with a message (`desk-71b-link-unsafe.png`).<br>• **Dialogs:** they open on Cancel and Escape returns focus to the trigger (Unpublish → More publish options).<br>• **Revert:** confirmed end to end, focus → More publish options.<br>• **Preview:** reachable by keyboard.<br>**P3:**<br>• focus drops (UXF-06, UXR3-01);<br>• the dead Preview stop (UXR3-06);<br>• the hidden link target (UXR3-02). |
| (c) Status, errors and recovery | **1.5** | **Errors and recovery:**<br>• the refusal names every field, and each is marked inline, Author included;<br>• Show field cycles;<br>• a referenced slug is refused with a clear message, and restoring it saves;<br>• the bulk refusal names the item and the fields, with "Queue the 1 other";<br>• the Delete dialogs warn about live and referenced use ("Used by 1 article — their author will show as unavailable");<br>• Revert restores exactly (`desk-20…`, `desk-35…`, `desk-88…`, `desk-34…`, `desk-68…`).<br>**P3:**<br>• the silent import (UXR3-08);<br>• inconsistent messages (UXR3-12). |
| (d) Responsive task completion | **1.5** | **Completed at 390 and at 200%:**<br>• log in → table → open → format and link far down a long body → refused queue → Show field → preview;<br>• Revert found in the menu;<br>• bulk select with refusal → import mapping → publish review → account menu → Site, Redirects and Page settings, including Revert in the Page menu (`mob-*`, `zoom-*`).<br>**P3:**<br>• Show field can't cycle (UXR3-03);<br>• the glyph-only status (UXR3-05);<br>• landmark and h1 gaps (UXR3-10);<br>• small targets (UXR3-11). |
| (e) Clear terminology; low friction compared with Webflow | **1.5** | **The user-defined labels are explained** by:<br>• the filter descriptions;<br>• the LIVE chip;<br>• the header live lines;<br>• the Unpublish dialog, which contrasts Unpublish with Revert (`desk-03…`, `desk-65…`).<br>**Friction removed:** auto slug, named references, tag tokens ("Already added"), autosave, computed reading time.<br>**P3 friction:**<br>• from the bottom of the form, Queue is **20 Shift+Tabs** away with no publish shortcut (the skip link plus Tab is a 2-key route, but only from the page top);<br>• the compact status (UXR3-05). |

**Totals:**
- **Area 7** = 1.5 + 1.5 + 1.5 + 1.5 + 2 = **8.0**
- **Area 8** = 1.5 + 1.5 + 1.5 + 1.5 + 1.5 = **7.5**

## axe-core summary

axe-core **4.10.2**, injected from `cdn.jsdelivr.net` with `addScriptTag`, then `axe.run(document)`. **26 scans** across 24 distinct screens and states; raw results are in `axe-summary.json`.

| Screen | Violations | Verdict |
| --- | --- | --- |
| Login | none | clean |
| Articles table, Products, Orders, Redirects | none | clean |
| Bulk selection; bulk refusal | none | clean |
| Editor, Preview (long article) | none | clean. The previous `scrollable-region-focusable` is gone. |
| Delete live, Delete referenced author, Unpublish and bulk Delete dialogs | none | clean. The previous danger-contrast hit is gone. |
| Import (empty and mapped); Publish site review | none | clean |
| Editor at rest, refused queue, scrolled, link popover open; Site settings; Page settings (1440 and 200%) | `label-title-only` ×1–8 † | false positive |
| Editor, queued (scan taken during the menu's exit) | `color-contrast` 1.04 on a menuitem, `aria-hidden-focus` ×2, `region` ×1 ‡ | transient; not present at rest |
| Account menu open | `region` ×1 § | best practice on a portalled popup |
| **Articles table (390)** | **`region` ×2** | **real → UXR3-10** |
| **Editor, compact (390)** | **`page-has-heading-one`, `region` ×2** | **real → UXR3-10** |

- **† `label-title-only` is a false positive.**
  - Every flagged control (Excerpt, Tags, Published at, SEO title, SEO description, Site and Page fields) has `aria-labelledby` pointing to a real visible `<label>`.
  - The flagged set follows the scroll position. At the top, the labels sitting below the fold are flagged, at y=1788–2395. Scrolled to the bottom, Excerpt (y=−1335) and Tags are flagged instead (run log s21).
  - So axe treats labels clipped by the scroll container as hidden.
- **‡ Transient exit state.** That scan ran right after Escape closed the More publish options menu. A re-scan of the same editor at rest has none of these hits.
- **Incomplete results (`needs review`):**
  - `aria-hidden-focus` comes from Base UI's focus guards and the inert background under modals. By hand, Tab and Shift+Tab stay inside dialogs.
  - `color-contrast` is "could not determine" under overlays. Measured by hand:

    | Text | Ratio |
    | --- | --- |
    | LIVE chip | 9.73:1 |
    | Draft | 8.00:1 |
    | Queued | 9.37:1 |
    | Muted | 7.32:1 |
    | Subtle | 4.82:1 |
    | Field error | 5.65:1 |
  - `aria-toggle-field-name`: the Featured switch is named through `aria-labelledby`.
  - `aria-valid-attr-value`: Base UI's `aria-controls` points to an unmounted popup.

## Keyboard-only task (create → format → link → tag → author → queue → back)

| Step | Keys and resulting focus |
| --- | --- |
| Log in | Tab to Email, type; Tab, type; Enter. Focus is then on `<body>`. |
| Reach New Article | Tab → **"Skip to records"**; Tab → **"Skip to New Article"**; Enter → focus on New Article; Enter → **focus in Title**. That is 2 Tabs, against 22 in the final review. |
| Title → Body | Tab: Slug (generated). Tab: Excerpt. Tab: toolbar ("Paragraph"). Tab: Body. |
| Format | Shift+Tab → toolbar; ArrowRight → Heading 2; Enter applies it and **returns focus to Body**. ⌘B → `<strong>`. |
| Link | Select the word, then ⌘K. **Focus goes to the URL input**, but the selection highlight vanishes (UXR3-02). Type `/docs`, Enter. **Focus returns to Body** and `<a href="/docs">` is created. |
| Cover | Tab → Browse files; Enter opens the OS file chooser. After upload, **focus is on `<body>`** (UXR3-01). Tab reaches the visible Alt text input. |
| Author | Enter opens the list; typeahead "UX r3"; Enter selects; **focus returns to the trigger**. |
| Tag | Type, then Enter makes a token. Typing a duplicate shows "Already added". |
| Published at | The native segments did not accept typed digits in headless Chrome. Not counted. |
| Queue | **20 Shift+Tabs** from Published at, then Enter. A refusal keeps focus on Queue; success moves focus to More publish options. |
| Back | Shift+Tab ×1, then Enter. **Focus returns to the record's grid row.** |
| Skip to editor | From the document start, Tab → "Skip to editor" (visible, but cramped: UXR3-07). Enter → the record heading; Tab → Queue to publish. |

**Also checked:**
- Select mode: focus goes to the first row.
- Cancel: focus goes to Select.
- Bulk Dismiss: focus goes to Update items.
- Opening a redirect: focus goes to its heading.
- **Back from a redirect: focus goes to `<body>`.**
- **Editor refusal Dismiss: focus goes to `<body>`.**

## Display modes

| Mode | Result |
| --- | --- |
| Reduced motion | `1e-05s` on the dialog, menu, toast and editor enter. The Publish dialog appears on the next frame. No animation at rest. |
| No preference | The dialog and menu fade 0 → 1 over about 165 ms and reverse on exit. An interrupted open reverses smoothly from 0.34 (run log s23). |
| Forced colours | The active collection and nav item get a Highlight fill (UXF-13 fixed). Focus rings are visible (2 px). **The selected tab and pressed toolbar buttons look like the others (UXR3-04).** Status glyphs and the LIVE chip keep their shapes (`desk-131…`). |

## Webflow comparison (daily article task)

**Webflow's documented path (W1, W2, W4):**
1. New item.
2. Type; the slug fills from Name; edits autosave.
3. Rich text.
4. Image and reference.
5. Preview.
6. Publish or stage.

**Three Acts, measured here:**
1. New Article; focus lands in Title.
2. Type the title; the slug is generated.
3. Write the WYSIWYG body: toolbar, ⌘B and ⌘K.
4. Add the cover and its labelled alt text.
5. Choose the author by name.
6. Add tag tokens.
7. Set Published at; reading time is computed.
8. Preview.
9. Queue. Every missing field is named and marked, and Show field cycles through them.
10. Publish site review.

**Remaining differences:**
- **Justified:** the site-wide review step, which follows from the static rebuild and is explained in the dialog.
- **Content-model choices:** the required cover and Published at.
- **Not justified, all P3:**
  - on a phone, the status is a glyph only and the issues can't be cycled (UXR3-05, UXR3-03);
  - by keyboard, 20 Shift+Tabs to Queue from the bottom of the form;
  - an import with no confirmation.

For a sighted desktop user with a mouse, the path is now at Webflow's documented parity, apart from the justified publish review.

## What I could not verify

- **Phones:** a real phone and its on-screen keyboard; all mobile results are from emulation.
- **Screen readers:** speech output from VoiceOver or NVDA. Only the accessibility tree, ARIA attributes and live regions were inspected.
- **Other engines:** Firefox and Safari focus, caret and forced-colours rendering.
- **Native zoom:** true browser zoom; 200% was emulated as 720×500 at DPR 2.
- **Publishing:** Publish site → Publish, with its progress and failure UI. Never clicked.
- **Unpublish:** the outcome after confirming. The dialog was opened and cancelled only, to keep the seeds live.
- **Native date entry:** typing into `datetime-local` segments by keyboard; the value was set with `fill`.
- **Rich paste:** reduction of pasted HTML and the refusal of pasted images.
- **Theme:** a light theme. The CMS is dark-only.
- **Asset cleanup:** removal of the three uploaded `ux-r3-cover.png` files from asset storage. They are not listed in Media Library.
- **Webflow:** no live Designer session; the comparison is documentation-based.
