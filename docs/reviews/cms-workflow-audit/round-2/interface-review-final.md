# Round 2: final interface review (areas 7 and 8)

Independent visual-design and accessibility re-review, 7 November 2026. The reviewer built no slice and did not write the previous review. The rubric is [contract.md](contract.md), areas 7 and 8, applied with the binding revisions and **Scoring hardening**. Webflow comparisons use the documented flow in [benchmark.md](../benchmark.md) (W1–W10) and [round-2/benchmark.md](benchmark.md); no live Webflow session was run.

## Verdict

| Area | Previous | Now | Pass bar |
| --- | --- | --- | --- |
| 7. Visual design and craft | 6.5 | **7.0 / 10** | 9.0: **fail** |
| 8. Interaction UX and accessibility | 6.0 | **6.5 / 10** | 9.0: **fail** |

- **Previous findings:** of UX-01 to UX-28, **24 fixed, 4 partly fixed (UX-01, UX-03, UX-23, UX-27), 0 not fixed**. All seven previous P2s are fixed or reduced to P3 residue. UX-05 and UX-07 are fixed as reported, but the new compact header that resolved UX-07 introduced UXF-01 and UXF-04.
- **New findings:** 0 P1, **4 P2**, 14 P3. The contract requires zero open P2, so neither area can pass.
- **Cap rule:** not applied. The closest candidate, UXF-03 (Preview cannot be scrolled by keyboard), is rated P2 rather than a blocker because the same formatted content stays reachable in the WYSIWYG Write tab and the publish task is not blocked. The reasoning is given under UXF-03.

**What changed since the baseline** (`output/playwright/cms-audit-r2/00–07*.png`):
- The plain textarea is now a WYSIWYG editor with a toolbar, shortcuts and a link popover.
- Slugs are generated from the title.
- Validation names every field at once.
- Statuses are shape-coded and explained.
- The publish actions fit each state, and a Live marker shows live items.
- Focus is managed on the core desktop path.

**What still fails:**
- The compact layout at 390 px and at 200% zoom hides publish status and removes Revert to live.
- The mobile formatting toolbar and link popover break on long articles.
- The Preview pane cannot be scrolled by keyboard.
- Destructive confirmation buttons fail contrast.

## Method and environment

- **App:** frozen production build at http://localhost:5196, using the API at :5195. The served bundle matches scratchpad `cms-frozen-final` (`index-D2DNHCNC.js`).
- **Browser:** Playwright MCP, with a fresh `browser.newContext()` for every run. Chromium on macOS.
- **Viewports:**
  - 1440×1000;
  - 390×844 with `isMobile`, `hasTouch` and DPR 2;
  - 200% zoom, emulated as a 720×500 CSS viewport at DPR 2.
- **Media emulation:** reduced motion (`reduce` and `no-preference`) and `forcedColors: active`.
- **Fixtures:** everything was prefixed "UX final":
  - three articles;
  - two CSV-imported rows. The CSV header "Name" was not mapped to Title, so these arrived as "Untitled", with slugs `ux-final-import-one` and `ux-final-import-two`.

  All five were deleted through the UI. Each slug was checked before deleting, and the Articles count is back to **40**. The two uploaded cover files (`ux-final-cover.png`) do not appear in Media Library, so there was no UI record to delete; they may remain in asset storage.
- **Seed records:** read-only. Unpublish, Revert, Delete and Publish site dialogs were opened and cancelled. **Publish site → Publish was never clicked.**
- **Concurrency:** other reviewers worked at the same time. Their fixtures ("Autosave A/B", "QA final …") came and went, and the Publish site count moved between 9 and 13. None of this affected the observations.
- **Test artifacts, not defects:**
  1. Pressing Enter 0 ms after a Playwright click in the body runs on ProseMirror's stale selection. The new paragraph lands at the document start (`desk-36-reopened-enter.png`). At 16 ms or more the selection is in sync. A human cannot press that fast.
  2. On macOS, End/Home scroll the editor rather than move the caret. This is platform behaviour.
- **Screenshots:** in `output/playwright/cms-audit-r2/review-ux-final/`. Every evidence path below is relative to that folder. The axe raw summary is `axe-summary.json`.

## Status of previous findings (UX-01 to UX-28)

| ID | Was | Status | Evidence (this review) |
| --- | --- | --- | --- |
| UX-01 Focus lost after state changes | P2 | **Partly fixed.** Focus now goes to the right place after: New → Title input; opening a row → the editor heading (`tabindex=-1`); Queue success → "More publish options"; refused queue → stays on Queue; Delete confirm → the next grid row; Back to table → the record's row; dialog Escape/Cancel → the trigger. **Residue** is listed as UXF-06 (P3). | `desk-10-new-article.png`, `kb-02-new-article-focus.png`, `kb-08-after-back.png`, `kb-15-queued.png`, `desk-140-after-delete.png` |
| UX-02 Collection actions out of Tab order | P2 | **Fixed.** The Tab trace is Search → Select → Export view → Import → New Article → Status → Sort → grid. 22 Tabs from the page top to New Article. | `desk-02-articles.png`, `kb-02-new-article-focus.png` |
| UX-03 Queue validation one field at a time | P2 | **Partly fixed.** The banner names every field ("5 fields need attention: Excerpt, Body, Cover image, Author, Published at") and updates live (5 → 4 after Excerpt was filled). **Residue (UXF-05):** Author gets no inline error or `aria-invalid`, and Show field skips it. | `desk-20-refused-queue-multi.png`, `desk-21b-after-fix-excerpt.png`, `desk-24-author-error.png` |
| UX-04 Slug not generated | P2 | **Fixed.** The slug fills while typing. The help line reads "Generated from the title — edit to override". | `desk-11-slug-generated.png` |
| UX-05 Status terms unclear | P2 | **Fixed on desktop**, with the user-defined labels kept:<br>• filter options carry descriptions;<br>• a LIVE marker appears in the table and list pane, with a tooltip and screen-reader text "live version on the site";<br>• the header shows the live-state line;<br>• the verb is unified as "Move to draft".<br>**Lost at compact widths (UXF-01).** | `desk-03-status-filter.png`, `desk-121-list-pane-tooltip.png`, `desk-67-draft-live.png`, `desk-83-bulk-menu.png` |
| UX-06 Publish badge contrast | P2 | **Fixed.** axe shows no color-contrast violation on the table or the Publish review. The button is named "Publish site, 9 queued". | `desk-02-articles.png`, axe table below |
| UX-07 Pinned chrome on small viewports | P2 | **Fixed.** In the editor, only a 49 px header stays pinned at both 390×844 and 720×500. The top bar, collection picker and refusal banner scroll away. **New compact-header issues:** UXF-01 and UXF-04. | `mob-16-editor-top.png`, `mob-17-refused-queue.png`, `zoom-03-editor.png` |
| UX-08 Toolbar Home/End | P3 | **Fixed.** End → Redo; Home → Paragraph; ArrowLeft wraps. | run log |
| UX-09 Focus dropped during Select close | P3 | **Fixed.** Enter, ArrowDown, Enter, then Tab at once lands on the next control. | run log |
| UX-10 Link popover covers the selection | P3 | **Fixed.** The popover opens below the selection: at 1440, selection bottom 187 and popover top 195; at 720, 290 and 298. | `desk-30-link-popover.png`, `zoom-04-link-popover.png` |
| UX-11 Stale refusal banner | P3 | **Fixed.** The banner count updates as fields are fixed. | `desk-21b-after-fix-excerpt.png` |
| UX-12 Save-failure copy | P3 | **Fixed.** It reads "Couldn't save: API request failed. Your changes are kept here and will be retried." Retry → Saved. | `desk-122-save-failed.png`, `desk-123-after-retry.png` |
| UX-13 Ambiguous Delete/Replace | P3 | **Fixed.** The buttons are named "Replace cover image" and "Delete cover image". | `desk-40-cover.png` |
| UX-14 Raw enums and unformatted money | P3 | **Fixed.** The tables show "In stock", "Paid", "Shipped" and "$1,546.00". | `desk-04-products.png`, `desk-05-orders.png` |
| UX-15 Status encoded differently | P3 | **Fixed.**<br>• Status uses one icon set across the table, list pane and page list (clock, pencil, check, eye-off), plus LIVE.<br>• Each status has a tooltip and screen-reader text.<br>• The shapes stay distinct in forced colours.<br>The remaining forced-colours nav issue is UXF-13. | `desk-121-list-pane-tooltip.png`, `desk-102-page-settings.png`, `desk-131-forced-colors.png` |
| UX-16 "Home /" header and preview domain | P3 | **Fixed.** The header shows "Home" with a path chip. The URL preview is `https://threeacts.dev/`. | `desk-102-page-settings.png` |
| UX-17 Read-only icons outside the field | P3 | **Fixed.** The icons are inset and vertically centred. | `desk-43-reading-time.png`, `desk-111-redirect-editor.png` |
| UX-18 Inconsistent disabled Save | P3 | **Fixed.** The disabled Save is identical in the Order editor and Site settings (`rgb(35,35,35)` / `rgb(154,154,152)`). | `desk-130-order-editor.png`, `desk-100-site-settings.png` |
| UX-19 Dialogs unanimated | P3 | **Fixed.** The dialog and backdrop animate opacity 0→1 over about 165 ms, with scale, ease-out. Exit reverses. | motion table below |
| UX-20 One-click sign-out | P3 | **Fixed.** There is an account menu: "Signed in as … / Sign out". Escape returns focus to the trigger. | `desk-113-account-menu.png`, `mob-24-account-menu.png` |
| UX-21 "Untitled" orphans | P3 | **Fixed.** New Article, then Back without typing, leaves no record behind (45 → 45). | `desk-120-after-abandoned-new.png` |
| UX-22 Bulk mode drops the h1 | P3 | **Fixed.** The heading reads "Articles · 2 selected", axe is clean, and Cancel stays on one row at 390. | `desk-82-select-two.png`, `mob-21c-bulk-refusal.png` |
| UX-23 Redirects naming and slashes | P3 | **Partly fixed.** The grid is now "Redirects table". Sources still have no leading `/` while targets do, and the code column truncates (UXF-08). | `desk-110-redirects.png` |
| UX-24 Clipped grid focus ring | P3 | **Fixed.** The inset outline is visible on all four sides. | `kb-09-grid-row-focus.png` |
| UX-25 Native login validation bubble | P3 | **Fixed.** Field errors and `aria-invalid` are set, and focus goes to the first invalid field. The border is not marked (UXF-12). | `desk-01b-login-empty-submit.png` |
| UX-26 No Delete/Export confirmation | P3 | **Fixed.** Toasts read "Deleted '…'" and "Exported 2 articles". An import toast was not observed (see Could not verify). | `desk-86-after-export.png`, `desk-140-after-delete.png` |
| UX-27 Initial JS 709 kB / 220 kB gzip | P3 | **Partly fixed.** No chunk is over 500 kB. The initial load is 7 files: **≈629 kB raw / ≈202 kB gzip** (main 293/90, atoms 287/95, lucide 31/10). TipTap (431/135) and the code editor (427/136) stay lazy. Settings is split out (41/12). | `cms-frozen-final/assets`, `gzip -9` |
| UX-28 32 px mobile toolbar targets | P3 | **Fixed.** The buttons are 40×40 in one horizontally scrolling row. | `mob-12-link-popover.png` |

## New findings

Legend: **P1** = blocked task or accessibility blocker. **P2** = material friction or a defect on a core path. **P3** = polish.

| ID | Sev | Finding | Repro | Evidence | Fix |
| --- | --- | --- | --- | --- | --- |
| UXF-01 | **P2** | **The compact editor header (390 px and 200% zoom) hides publish status and removes Revert to live.**<br>• `Status()` returns null when `compact`, so the status chip is hidden.<br>• `LiveState` renders the live line only as `sr-only` (`record-editor.tsx:562-563`, `:579`).<br>• "Revert to live version" is not rendered at all, and the publish menu offers only "Unpublish" (or "Move to draft"). A draft of a live article therefore cannot be reverted on a phone or at 200% zoom.<br>• Sighted users see only "Saved" and two adjacent icon buttons, "…" and "⋮".<br>• The record title truncates to about 9 characters ("Draft, q…"). | Open "Draft, queued, live…" at 390×844 or 720×500, then open More publish options | `mob-08-header-draftlive.png`, `mob-09-draftlive-publish-menu.png`, `zoom-08-header-queued.png`, `zoom-08-header-published.png` | • Keep a compact status pill: icon plus short label ("Draft · Live"), as in the mobile table.<br>• Add "Revert to live version" to the More publish options menu whenever `canRevert`.<br>• Give the title its own row on compact layouts. |
| UXF-02 | **P2** | **Destructive confirm buttons fail contrast:** white on `#e4715c` = **3.08:1** at 12 px (AA needs 4.5:1). This covers Delete (single and bulk) and Unpublish, and axe flags it as serious. The token is `--color-cms-danger` (`theme.css:43`), used by the `danger` variant (`atoms/styles.ts:103`) in `confirm-dialog.tsx:43`. | Open Delete on any record, or Unpublish on a published one | `desk-66-delete-live-dialog.png`, `desk-65-unpublish-dialog.png`, `desk-87-bulk-delete-dialog.png`, `axe-summary.json` | Use a darker danger fill for solid buttons (about `#b4442f` or darker with white text), or near-black text on the coral. Keep the coral for text and outlines. |
| UXF-03 | **P2** | **Preview cannot be scrolled with the keyboard.**<br>• The Preview ScrollArea viewport keeps `tabindex=-1` after the tab switch: its overflow is not re-measured until a wheel or resize event.<br>• Tab lands on the `tabpanel` (`tabindex=0`, class `outline-none`), which is the viewport's ancestor. Its focus is invisible, and ArrowDown, PageDown, Space and End scroll nothing (scrollTop stays 0/350).<br>• The next Tab goes to Duplicate. The mouse wheel scrolls.<br>• axe reports `scrollable-region-focusable` (serious). This is WCAG 2.1.1 (Keyboard) and 2.4.7 (Focus Visible).<br>• Rated P2 rather than P1 because the identical formatted content is reachable in the WYSIWYG Write tab. | Open a long article → Preview tab (Enter) → Tab → PageDown | `desk-52-preview-keys-no-scroll.png`, `desk-51-preview-keyboard-scroll.png`, `record-editor.tsx:879`, `record-editor-layout.tsx:20` | • Make the scroll viewport itself the focusable panel, or set `tabIndex=0` whenever the content overflows, re-measured with a ResizeObserver on the preview content.<br>• Add a `focus-visible` ring to the panel. |
| UXF-04 | **P2** | **On a phone, long articles can't be formatted comfortably.**<br>• The toolbar has `sticky top-0` (`rich-text-editor.tsx:328`) but does not stick in the compact scroll container. While editing text lower down, it sat at **−971 px**.<br>• To format, the user scrolls back up to the toolbar. Tapping Link then anchors the popover to the far-away selection: the input gets focus at **y=1335 on an 844 px screen**, and no popover is visible. | 390×844 → open a long article → select a word low in the body → scroll up to the toolbar → tap Link | `mob-11-toolbar.png`, `mob-13-selection-far-down.png`, `mob-14-link-popover-offscreen.png` | • Fix the sticky offset for the compact scroll container (`top` equal to the 49 px header), or dock the toolbar to the bottom on touch devices.<br>• Open the link UI in view (a sheet on mobile) and focus it without `preventScroll`. |
| UXF-05 | P3 | **Queue refusal leaves Author unmarked.** The banner lists Author first, but Author has no inline message and no `aria-invalid`.<br>• **Show field** always goes to the first `[data-field-error]`, so it skips Author and lands on Published at.<br>• For Body, Show field focuses the toolbar's "Paragraph" button rather than the text area (`record-editor.tsx:265-274`: the selector order picks `button` before `[contenteditable]`).<br>• Show field never advances to the next field. | New article with only a title → Queue → Show field | `desk-24-author-error.png`, `kb-12-show-field.png`, `desk-22-body-error.png` | • Give reference Selects the same field error and `aria-invalid`.<br>• Prefer `[contenteditable]`, then inputs, then buttons.<br>• Make repeated Show field presses cycle through the fields: "Show next field (2 of 4)". |
| UXF-06 | P3 | **Residual focus drops to `<body>`** after:<br>• entering Select mode (Enter on Select);<br>• Cancel in Select mode;<br>• Dismiss on the bulk refusal;<br>• opening a redirect row (the Redirect editor never focuses its heading);<br>• Back from an abandoned new record. | Select (keyboard) → `document.activeElement` | `desk-81-select-mode.png`, `desk-111-redirect-editor.png`, run logs | • Focus the first row checkbox or the "N selected" heading on entering Select mode.<br>• Return focus to Select on Cancel, and to Update items on Dismiss.<br>• Reuse the editor-heading focus for static editors.<br>• Focus the grid on Back from a discarded record. |
| UXF-07 | P3 | **Import mapping doesn't mark required fields or alias Name → Title.** A Webflow-style "Name" column stayed "— Ignore —", so 2 "Untitled" records were created. The only hint was the generic "2 records need required content". | Import a CSV with Name, Slug and Excerpt columns | `desk-91-import-preview.png`, `desk-92-after-import.png` | • Auto-map Name to Title.<br>• Mark required targets.<br>• Warn "Title is not mapped — 2 records will be Untitled". |
| UXF-08 | P3 | **Redirects table:** the Code column truncates "308 Perm…" and "302 Tem…" while Target is wide. Sources have no leading `/` while targets do (UX-23 residue). | Site → Redirects | `desk-110-redirects.png` | • Size the code column to its content, or show just the number with a tooltip.<br>• Show sources as `/path`. |
| UXF-09 | P3 | **The caret can sit under the sticky toolbar.** ProseMirror's scroll-into-view ignores the 41 px sticky toolbar. After scrolling away and typing, the caret line landed at y=170 under the toolbar (165–206). | Scroll the body past the caret, then type | `desk-33-caret-after-end.png` | Set `editorProps.scrollMargin` and `scrollThreshold` top to the toolbar height. |
| UXF-10 | P3 | **Preview heading order is inverted:** the article title is an `h3` while body headings are `h2`. | Preview any article with `##` headings | `desk-50-preview.png` | Render the title as `h2` (or one level above the body headings) and shift the body headings down. |
| UXF-11 | P3 | **No skip link on the table view.** It takes 22 Tabs to reach New Article, through 12 collection buttons. The editor has "Skip to editor", which works: it is the first Tab stop and focuses the heading. | Log in → Tab | `kb-02-new-article-focus.png`, `kb-17-skip-link-visible.png` | Add "Skip to records". |
| UXF-12 | P3 | **Invalid fields show only a red message.** The border stays neutral on login, Excerpt and Published at. | Submit an empty login or a refused queue | `desk-01b-login-empty-submit.png`, `desk-20-refused-queue-multi.png` | `data-invalid:border-cms-danger` on controls. |
| UXF-13 | P3 | **In forced-colours mode the active collection and top-nav item look like the others:** every item gets the same system border. | Forced colours → CMS | `desk-131-forced-colors.png` | Add a `forced-colors` rule: `aria-current` / `[data-active]` gets `Highlight`, or a thicker border. |
| UXF-14 | P3 | **Select mode hides the active search box while the filter still applies** ("2 of 42 records"). The selection scope is easy to misread. | Search "UX final" → Select | `desk-81-select-mode.png` | Show the active query as a chip, for example "Search: UX final ×", in Select mode. |
| UXF-15 | P3 | **The Site and Page settings headers pack** save state, live line, Revert, status, split button and Save into one line. At 390 px this wraps into three right-aligned rows. The record editor uses a two-line title/state header. | Site or Page at 1440 and 390 | `desk-100-site-settings.png`, `mob-27-page-settings.png` | Reuse the record-editor header: the title and state on line 1, the actions on the right. |
| UXF-16 | P3 | **The bulk refusal names the failing item and fields but gives no way to open it.** It offers only "Queue the 1 other" and Dismiss. | Select an incomplete and a complete item → Update items → Queue | `desk-84-bulk-queue-confirm.png`, `mob-21c-bulk-refusal.png` | Make each item name a button that opens the record with Show field. |
| UXF-17 | P3 | **The cover alt-text input has no visible label.** The label is screen-reader only, "Alt text for {file}", and the placeholder disappears once a value is typed. | Upload a cover | `desk-40-cover.png` | Show a small "Alt text" label above the input. |
| UXF-18 | P3 | **The initial JS is still about 629 kB raw / 202 kB gzip** (UX-27 residue). Base UI atoms alone are 287/95 kB. | — | `cms-frozen-final/assets` | Split the atoms chunk by route (dialogs, import and settings on demand). |

## Criterion scores and evidence

**Scoring rule I applied, for consistency:**
- An open P2 in a criterion caps it at **1**.
- P3-only residue caps it at **1.5**.
- **2** needs complete direct evidence and no open finding.

### Area 7: Visual design and craft — 7.0 / 10

| Criterion | Score | Evidence |
| --- | --- | --- |
| (a) Hierarchy and typography | **1.5** | **Strengths:**<br>• a clear editor hierarchy: uppercase section labels, then label, help, control;<br>• a two-line record header (title, then save state · live state);<br>• strong preview typography and the serif login (`desk-11-slug-generated.png`, `desk-50-preview.png`, `desk-01-login.png`).<br>**Limitation:** page-level headings are still weak. The h1 "Articles" is 15 px/600, the record h2 14 px, and the nav 14 px (`desk-02-articles.png`). |
| (b) Spacing, density, alignment and content widths | **1.5** | **Strengths:**<br>• a 711 px content column in the article editor, Site settings, Page settings and Redirect editor (`desk-11…`, `desk-100…`, `desk-102…`, `desk-111…`);<br>• inset computed and read-only icons (`desk-43-reading-time.png`);<br>• two-line titles in the list pane.<br>**Limitations (P3):**<br>• the crowded settings header (UXF-15);<br>• the truncated Redirects code column (UXF-08);<br>• bundle size (UXF-18). |
| (c) Coherent controls and states, including the rich-text toolbar | **1** | **Strengths:**<br>• the toolbar has coherent pressed states, separators, disabled Undo/Redo and shortcut tooltips (`desk-31-toolbar-formatted.png`);<br>• status is unified by icon shape, label, LIVE and tooltip (`desk-02…`, `desk-121…`);<br>• disabled Save is unified (`desk-130…`);<br>• enum labels and currency are formatted (`desk-04…`, `desk-05…`).<br>**P2:** the solid danger buttons fail contrast at 3.08:1 (UXF-02).<br>**P3:** invalid borders are not marked (UXF-12). |
| (d) Responsive states at 390 px and 200% zoom | **1** | **Strengths:**<br>• no horizontal overflow on login, table, editor, preview, bulk view, import, publish review, site, redirects or page settings, at either size (scripted `scrollWidth` checks);<br>• pinned chrome is down to 49 px;<br>• 40 px toolbar targets;<br>• dialogs fit (`mob-23…`, `zoom-06…`).<br>**P2:**<br>• the compact header hides status and Revert (UXF-01);<br>• the mobile toolbar is not sticky and the popover lands off-screen (UXF-04). |
| (e) Purposeful, interruptible motion with reduced-motion handling | **2** | **rAF samples:**<br>• the dialog and backdrop go 0→1 opacity over about 165 ms with opacity+scale ease-out;<br>• exit reverses (1 → 0.51 → 0.26 → 0.08);<br>• the select popup behaves the same;<br>• toasts use `transition-[opacity,translate]` 200 ms (`toast.tsx:82`).<br>**Reduced motion:** `reduce` gives `1e-05s` on the dialog, select, buttons, toast and save glyph (global rule `styles.css:29-35`).<br>**At rest:** `document.getAnimations()` is empty. |

### Area 8: Interaction UX and accessibility — 6.5 / 10

| Criterion | Score | Evidence |
| --- | --- | --- |
| (a) Discoverable actions | **1.5** | **One contextual primary action per status:**<br>• Unpublished → Queue to publish;<br>• Draft (live) → Queue ▾ plus an inline "Revert to live version";<br>• Queued → "…" → Move to draft;<br>• Published → "…" → Unpublish.<br>(`desk-10…`, `desk-67…`, `desk-61…`, `desk-64…`)<br>**Also present:** Site and Page settings got the same actions (`desk-100…`, `desk-102…`); the account menu (`desk-113…`); Show field; status tooltips.<br>**P3:**<br>• no way to open the failing item from the bulk refusal (UXF-16);<br>• no skip link on the table (UXF-11). |
| (b) Keyboard, focus and overlays, including the toolbar and link popover | **1** | **Toolbar:** roving with arrows plus Home/End.<br>**Link popover:**<br>• ⌘K opens it with focus in the input; Enter applies and returns to Body with the selection kept;<br>• the edit popover offers "Remove link";<br>• Escape restores the selection;<br>• unsafe schemes are refused (`kb-11…`, `kb-11b…`, `desk-30b…`).<br>**Dialogs:**<br>• dialogs trap focus;<br>• Escape/Cancel return focus to the trigger;<br>• the confirm dialogs open on Cancel.<br>**Focus management:** handled on New, open, queue, delete and back.<br>**Skip link:** "Skip to editor" works (`kb-17…`).<br>**P2:** Preview can't be scrolled or seen focused by keyboard (UXF-03).<br>**P3:**<br>• residual focus drops (UXF-06);<br>• the caret can sit under the toolbar (UXF-09). |
| (c) Status, errors and recovery | **1.5** | **Status and errors:**<br>• the refusal banner names every field and updates live;<br>• inline errors appear on the fields;<br>• Couldn't save → Retry → Saved (`desk-122…`, `desk-123…`);<br>• the bulk refusal names the item and fields, with "Queue the 1 other" (`desk-84…`);<br>• the Delete dialog warns when an item is live (`desk-66…`);<br>• Delete and Export toasts appear;<br>• tag duplicates are refused with a status message.<br>**P3:** Author is not marked and Show field skips it (UXF-05). |
| (d) Responsive task completion | **1** | **Completed at 390 px:** log in → table → open → refused queue → preview → bulk select plus bulk refusal → import dialog → publish review → account menu → Site, Redirects and Page settings (`mob-*`).<br>**Completed at 200% zoom:** editor, link popover, preview, publish dialog and page settings (`zoom-*`).<br>**P2:**<br>• Revert to live is impossible at compact widths and status is not visible (UXF-01);<br>• formatting and linking in long bodies on a phone (UXF-04). |
| (e) Clear terminology; low friction compared with Webflow | **1.5** | **The user-defined labels are now explained** by:<br>• the filter descriptions ("Draft — Edited, not yet queued; any live version stays on the site");<br>• the LIVE marker;<br>• the header lines: "Not on the live site", "Draft changes — live site unchanged", "Queued — goes live at the next publish", "Live site is up to date";<br>• the Unpublish dialog, which contrasts Unpublish with Revert.<br>**Friction removed:** auto slug, all-field validation, named references, tag tokens, autosave.<br>**P3:**<br>• the import Name→Title mapping (UXF-07);<br>• a never-live item reads "Unpublished" when new but "Draft" after Move to draft (`desk-62…`). This follows the user's labels and is explained by the header, so it is not counted as a defect. |

**Area totals:**
- **Area 7** = 1.5 + 1.5 + 1 + 1 + 2 = **7.0**
- **Area 8** = 1.5 + 1 + 1.5 + 1 + 1.5 = **6.5**

## axe-core summary

axe-core 4.10.2, loaded from jsDelivr with `addScriptTag`, then `axe.run(document)`. Run at 1440×1000 on 5196 across **16 screens**. Raw results: `axe-summary.json`.

| Screen | Violations | Incomplete (needs review) |
| --- | --- | --- |
| Login | none | none |
| Articles table | none | color-contrast 4 ¶ |
| Bulk selection | none | none |
| Editor, Write | label-title-only (serious) ×4 † | aria-toggle-field-name 1 ∥, color-contrast 1 |
| Editor, Preview | **scrollable-region-focusable (serious) ×1 — real (UXF-03)** | none |
| Editor, refused queue | label-title-only ×4 † | aria-toggle-field-name 1, color-contrast 1 |
| Link popover open | label-title-only ×4 † | aria-hidden-focus 6 ‡, aria-valid-attr-value 1, aria-toggle-field-name 1, color-contrast 1 |
| Delete dialog | **color-contrast (serious) ×1, 3.08:1 — real (UXF-02)** | aria-hidden-focus 23 ‡, color-contrast 1 |
| Unpublish dialog (contrast only) | **color-contrast ×1, 3.08:1 — real (UXF-02)** | — |
| Publish site review | none | aria-hidden-focus 23 ‡, color-contrast 1 |
| CSV Import dialog | none | aria-hidden-focus 8 ‡, color-contrast 4 |
| Site settings | label-title-only ×1 † | aria-toggle-field-name 1, color-contrast 1 |
| Redirects | none | none |
| Page settings | label-title-only ×4 † | color-contrast 1 |
| Orders table | none | none |
| Account menu open | region (moderate) ×1 § | aria-hidden-focus 6 ‡, aria-valid-attr-value 1, color-contrast 4 |

- **The previous serious hit is gone.** The Publish site badge was flagged on 9 of 10 screens before; it now has 0 hits.
- **† `label-title-only`: false positive.**
  - Every flagged input or textarea has `aria-labelledby` pointing to a visible `<label>` (Tags, Published at, SEO title, SEO description, JSON-LD, OG fields), and Playwright `getByLabel` resolves each one.
  - The flagged set follows the scroll position. At the top of the editor axe flags Tags, Published at and both SEO fields. Scrolled to the bottom, it flags **Title** and Tags instead.
  - So axe treats labels clipped by the scroll container as not visible.
- **‡ `aria-hidden-focus`:** Base UI focus guards (`aria-hidden` spans with `tabindex=0`) and the inert background while a modal is open. I checked by hand: Tab and Shift+Tab stay inside the dialogs, and Escape returns focus to the trigger.
- **§ `region` on the account menu:** the portalled menu popup sits outside the landmarks while open. This is a best-practice rule on a transient popup; recorded, not scored.
- **¶ `color-contrast` incomplete in the table:** the status text sits under a tooltip-trigger overlay. Measured by hand against `#1a1a19`: Draft 8.00:1, Queued 9.37:1, Published 9.73:1, Unpublished 7.32:1. All pass.
- **∥ `aria-toggle-field-name`:** the Featured switch is named "Featured" through `aria-labelledby` (`getByRole('switch', {name:'Featured'})` finds 1).

## Keyboard-only task (create → format → link → tag → author → queue → back)

| Step | Keys and focus |
| --- | --- |
| Login | Tab to Email, type; Tab, type; Enter. Focus is then `<body>`; the first Tab goes to "CMS". |
| Reach New Article | **22 Tabs** (top bar 5, collections 12, Search, Select, Export, Import, New), then Enter. **Focus lands in Title.** |
| Title → Body | Tab: Slug, which is already generated. Tab: Excerpt. Tab: the toolbar ("Paragraph", roving). Tab: Body. That is 4 Tabs. |
| Format | Shift+Tab → toolbar; ArrowRight → Heading 2; Enter applies it, and **focus returns to Body**. Home and End work in the toolbar. |
| Link | Select text with Shift+Arrow, then ⌘K. Focus goes to the URL input. Type `/docs`, Enter. **Focus returns to Body with the selection kept.** ⌘K on the link shows "Remove link"; Escape restores the selection. |
| Author | Enter opens the list; typeahead "Th" → Thandi Mokoena; Enter selects. **Focus goes back to the trigger.** A Tab right after selecting is not lost. |
| Tag | Type, then Enter makes a token; focus stays in the input. A duplicate gives "styling is already added." |
| Queue | From Published at, **16 Shift+Tabs** reach Queue, then Enter. A refusal keeps focus on Queue, and Tab 1 reaches Show field. Success moves focus to "More publish options". |
| Back | Shift+Tab ×1 → Back to table, then Enter. **Focus returns to the record's grid row.** |
| Skip link | "Skip to editor" is the first Tab stop in the editor view. Enter focuses the editor heading; the next Tab reaches the primary publish action. |

**Not completed by keyboard in automation:**
- the native `datetime-local` segments (set by `fill`);
- the cover file picker, which is an OS dialog (set by `setInputFiles`).

## Reduced motion

| Measurement | No preference | Reduce |
| --- | --- | --- |
| Publish site dialog and backdrop | opacity 0→1 over about 165 ms; `opacity, scale 0.15s ease-out`; exit 1→0.08 in about 110 ms | `1e-05s`; on screen at the next frame |
| Status select popup | opacity 0→1 over about 165 ms | `1e-05s` |
| Toast | `transition-[opacity,translate]` 200 ms (`toast.tsx:82`) | `1e-05s` (computed) |
| Save-state glyph and buttons | 150 ms colour/opacity | `1e-05s` |
| `document.getAnimations()` at rest | none | none |

## Webflow comparison (daily article task)

**Webflow's documented path (W1, W2, W4):** New item → type (the slug fills from Name; autosave) → preview → publish or stage.

**Three Acts now:**
1. New Article; focus lands in Title.
2. Type the title; the slug is generated.
3. Write in the WYSIWYG body.
4. Add a cover and alt text.
5. Choose an author by name.
6. Add tags as tokens.
7. Set Published at.
8. Preview.
9. Queue. Every missing field is named.
10. Publish site review.

**Remaining differences:**
- **Justified:** the site-wide review step, which follows from the static rebuild and is explained in the dialog.
- **Content-model choices:** Published at and the cover are required fields.
- **Not justified:**
  - on a phone, the long-body formatting flow (UXF-04) and the lost Revert (UXF-01);
  - reaching Queue from the bottom of the form costs about 16 Shift+Tabs, with no publish shortcut, although the skip link plus one Tab is a 2-key route from the page top.

Desktop friction for a sighted mouse user is now close to Webflow's documented flow.

## What I could not verify

- **Phones:** a real phone and its on-screen keyboard, including whether the OS scrolls the off-screen link input into view in UXF-04. Only emulation was used.
- **Screen readers:** speech output from VoiceOver or NVDA. Only the accessibility tree, ARIA attributes and live regions were inspected.
- **Other engines:** Firefox and Safari focus and caret behaviour.
- **Native zoom:** true browser zoom; 200% was emulated.
- **Confirmed dialogs:** the outcome and focus target after confirming **Revert to live** and **Unpublish**. These dialogs were opened and cancelled only, to leave the seeds untouched.
- **Publishing:** the Publish site → Publish outcome, progress and failure UI. Never clicked.
- **Import:** a success toast or confirmation after **Import**. The dialog closed and the count updated, but no toast was captured.
- **Rich paste:** reduction of pasted HTML to the subset, and the refusal of pasted images.
- **Bulk execution:** bulk Delete, Unpublish and Move to draft on shared data. Only the refusal path was run; the delete dialog was opened and cancelled.
- **Native controls:** typing into `datetime-local` segments and the OS file picker.
- **Cleanup:** removal of the two uploaded cover files from asset storage. They are not listed in Media Library.
- **Theme:** a light theme. The CMS is dark-only.
- **Webflow:** no live Designer session; the comparison is documentation-based.
