# Round 2 — Webflow CMS benchmark, re-run against the new editor

Same method and official sources as [round 1](../benchmark.md) (W1–W10 there). Webflow ease of use is compared from its documentation, not from a timed live Designer session. Three Acts results cite round-2 evidence: scripts in `browser/`, outputs in `output/playwright/cms-audit-r2/`.

**Status legend**
- **Parity** — the workflow outcome matches Webflow's for this use.
- **Different** — the same need is met by another mechanism; the difference is named.
- **Gap** — absent; the reason and the workflow relevance are stated.

## Coverage matrix

| Capability | Webflow (doc) | Three Acts after round 2 | Status |
| --- | --- | --- | --- |
| Create / edit / duplicate / delete items | Structured items, draft on create [W1] | Registry-driven editor; New creates a server record; Duplicate makes an unpublished copy with a distinct slug | Parity |
| Autosave | Edits autosave into a draft [W2] | Debounced, serialised autosave for publish-workflow collections, with mid-flight edits kept, a conflict pause, Retry with backoff, and a flush before navigation (`autosave.js`). Data collections keep explicit Save because their saves are live immediately. | Parity for editorial content; Different for operational data, deliberately |
| Draft vs live | A live item can hold draft changes [W3] | The live snapshot is untouched by drafts and autosave. The header states "Draft changes — live site unchanged". | Parity |
| Revert draft to live | Discard changes on a published item | "Revert to live version" restores every field type and returns the item to Published (`publish-actions.js`) | Parity |
| Publish controls | Publish, stage, unpublish, archive [W2] | Contextual primary action (never a no-op): queue, move back to draft, unpublish with confirmation. The site publishes through a reviewed queue plus a static rebuild. | Different: a static rebuild, not instant item publishing |
| Archive | Keeps the item, removes it from the site [W2] | "Unpublished" keeps the item and removes its live snapshot on the next build | Different name, same outcome |
| Scheduling | Future publish date [W1] | None | Gap: needs a hosted cron rebuild; not a current workflow need |
| Rich text | WYSIWYG headings, emphasis, links, lists, quotes, media; rich paste [W7] | Lazy TipTap editor: H2/H3, bold, italic, code, links (safe-scheme allowlist), bullet/numbered lists, quote, undo/redo; toolbar, shortcuts and Markdown input rules; paste reduced to the subset. The site and Preview render the same AST. | Parity for text formatting. Gap: inline images in the body (paste is refused with a message; cover and gallery fields exist) |
| Content preview | Preview the Collection page [W4] | Write/Preview tabs for articles, FAQs and products (registry `preview`) using the shared AST, with links inert in Preview | Different: content preview, not the exact live layout |
| Search / filter / sort | Search, filters, sortable fields [W1] | Search, status filter, name/date sorts, no-results reset | Parity for the daily workflow. Gap: date-range filter |
| References | Reference fields, shown by name [W5] | Named choices in the editor and names in tables, with a missing-reference marker | Parity |
| Multi-reference | Multiple ordered references [W6] | Tags as tokens; storage stays comma text | Different: no relational multi-reference |
| Media metadata | Typed images and files, alt text [W5] | Image/gallery/file/video with alt text, gallery reordering, and the alt input correctly labelled (round-2 fix) | Parity |
| Bulk operations | Select, bulk publish/unpublish/delete/export [W1] | Visible-scope selection, count confirmations, bulk queue/unpublish/delete/export | Parity |
| CSV import | Mapping, preview, errors [W8] | Mapped preview, row errors, create-only (labelled) | Parity for create. Gap: update-by-ID import |
| CSV export | Full or selected [W8] | Full view or selection; rich bodies export as their Markdown subset | Parity |
| Page SEO / OG | Edit SEO and OG per page [W4] | Page settings with previews, fallbacks and JSON-LD validation | Parity |
| Slug change on live item | URL changes break links | Inline warning on a live record's slug that points to Redirects | Parity |
| Validation | Required fields block publishing | Drafts may be incomplete; queue and publish enforce the rules with field-level messages | Parity (pending verification of the round-2 fix) |
| Roles / collection access / comments | Roles, Enterprise restrictions, comments [W9, W10] | One editor role | Gap: 1–2 operators |
| Localization | Localized CMS [W8] | Single locale | Gap: not needed |
| Schema editing in UI | Designer edits collections [W9] | Developer-owned registry | Different by design |

## Ease-of-use comparison: daily article task

**Webflow, documented path:**
1. Open the collection and choose New item.
2. Type into the fields; rich text formats in place; edits autosave as a draft.
3. Preview.
4. Publish or stage.

**Three Acts, round 2 (`article-workflow.js`):**
1. Choose New Article.
2. Type into the fields.
   - The body formats in place: shortcuts, Markdown input rules and the toolbar.
   - The author is chosen by name.
   - Tags become tokens.
   - Autosave persists without a Save step.
3. Preview the content.
4. Queue to publish. A missing required field is named on the field itself.
5. Publish site reviews the queue and rebuilds.

The remaining extra step compared with Webflow is the site-wide publish review, which follows from static publishing. It is explained in the review dialog.
