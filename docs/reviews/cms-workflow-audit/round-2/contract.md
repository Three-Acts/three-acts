# CMS workflow audit, round 2: contract and rubric

Defined 6 November 2026, before any round-2 change. Round 1 ([contract](../contract.md), [scorecard](../scorecard.md)) reported 9.28/10. Round 2 is a **strategic reset**: an independent re-inspection of the running CMS found that round 1 reached its score partly by excluding gaps that do matter to the daily editorial workflow.

## Why round 1's verdict is reopened

Observed on the dev CMS (`output/playwright/cms-audit-r2/00–07*.png`):

1. **Long-form writing is a plain textarea.** The journal body, product descriptions and FAQ answers use `##`/`-` conventions explained in a help line. Webflow's Rich Text field is WYSIWYG. Writing articles is the main editorial task, so this is a core gap, not an optional extra. Round 1 excluded it.
2. **References show as slugs in the table** (`maya-rosenberg`, `case-studies`). Webflow shows item names.
3. **Tags are a comma-separated text box.**
4. **There is no autosave.** Saving is explicit (Webflow autosaves drafts). The article being edited also states that reading time "is computed from the body on every save — nobody types it in", but it is a manual number field.
5. **The primary action contradicts the state.** A published record with no changes still shows "Queue to publish" as its main action.
6. **Layout is inconsistent.** Site settings fields stretch the full 1,136 px while the record editor uses about 712 px. Page-list status is shown by unlabelled coloured dots. The record-list pane truncates most titles.
7. **The code is hard to compose.** `use-cms-workspace.ts` is 890 lines and returns 50 values that are prop-drilled. `RecordEditor` takes 17 props and hardcodes `collection.id === "articles"`. This is the configuration-heavy shape that *Composition Is All You Need* argues against.

## Scope

**In scope (fix):** items 1–7, plus anything the verification loop exposes in the existing workflow (articles, authors, categories, FAQs, products, media, publishing, bulk, CSV, site/page settings, redirects).

**Kept out, still disclosed as Webflow gaps:**

| Gap | Reason |
| --- | --- |
| Scheduled publishing | Needs hosted cron/rebuild infrastructure |
| Multi-reference schema | Tags get a token UI; storage stays comma text |
| Localization | Content is single-locale |
| Roles / collection RBAC / comments | Product has 1–2 operators |
| Schema-editing UI | The registry is developer-owned by design |
| CSV update-by-ID import | Create-only, labelled as such |
| Inline images inside rich text | Cover and gallery fields cover current media |
| Column pinning / customization | Not a current need |

No deployment, no hosted data changes, no commits unless the user asks. Prior uncommitted work is preserved; a tarball checkpoint is at `$SCRATCH/checkpoint-r2-start.tgz`.

## Rubric (fixed now; scores may not be raised by relaxing it)

Nine areas. Each has five criteria scored **0 / 1 / 1.5 / 2**:

- **0** — absent or broken.
- **1** — partial, or material friction.
- **1.5** — usable, with one concrete minor limitation.
- **2** — complete for the scoped workflow, with direct evidence.

Area score = sum. **Overall** = equal-weighted mean. **Pass:** every area ≥ 9.0 **and** overall ≥ 9.0.

Two hard rules:

- A reproducible data-loss, data-safety or accessibility-blocking defect caps its area at 6.0.
- Unverified counts as **not** passing.

Visual, UX and code scores must come from reviewers who did not build the slice.

| # | Area | Criteria (each /2) |
| --- | --- | --- |
| 1 | **Authoring & recovery** | (a) create/edit/duplicate/delete round trip<br>(b) long-form rich text: WYSIWYG H2/H3, bold, italic, inline code, links, bullet/numbered lists, quote; toolbar + shortcuts; paste reduced to the supported subset; stored format is safe and round-trips<br>(c) required/unique/typed validation with field-level feedback<br>(d) work protection: autosave of existing records, dirty/conflict/navigation guards, no lost keystrokes during in-flight saves<br>(e) save-state clarity (Saving / Saved / failed + retry) and keyboard save |
| 2 | **Organization & bulk** | (a) collection navigation and record-list legibility (status visible, titles readable)<br>(b) search and no-results recovery<br>(c) status filtering<br>(d) sorting<br>(e) transparent, safe bulk selection and actions |
| 3 | **Media & relationships** | (a) typed image/file/video handling<br>(b) alt text and gallery ordering<br>(c) human-readable references in the editor **and** in tables<br>(d) unknown/missing reference handling<br>(e) tags as tokens, persistence and error feedback |
| 4 | **Publishing safety & clarity** | (a) live snapshot preserved by drafts and autosave<br>(b) queue validation parity<br>(c) a contextual primary action per status, never one that does nothing<br>(d) progress/failure/retry<br>(e) unpublish vs draft distinction and revert-to-live |
| 5 | **Import/export** | (a) CSV parse/map<br>(b) valid-import feedback<br>(c) row-level failure clarity<br>(d) selection/full export<br>(e) round-trip integrity, **including rich-text bodies** |
| 6 | **Settings & SEO** | (a) site settings<br>(b) page selection/edit/save<br>(c) SEO previews/fallbacks<br>(d) structured metadata validation<br>(e) navigation safety, with layout and status legibility matching the record editor |
| 7 | **Visual design & craft** | (a) hierarchy/typography<br>(b) spacing/density/alignment and consistent content widths<br>(c) coherent controls/states, including the rich-text toolbar<br>(d) responsive states at 390 px and 200% zoom<br>(e) purposeful, interruptible motion with reduced-motion handling |
| 8 | **Interaction UX & accessibility** | (a) discoverable actions<br>(b) keyboard/focus/overlays, including the editor toolbar and link popover<br>(c) status/errors/recovery<br>(d) responsive task completion<br>(e) clear terminology, low friction vs Webflow's documented flow |
| 9 | **Code quality & composability** | (a) Base UI used semantically with `render` composition<br>(b) compound components over boolean/config props (Rojo); no collection-id hardcoding<br>(c) state split into focused providers/hooks with a stable state/actions interface; async integrity kept<br>(d) provider-neutral contracts; a shared format module, not duplicated parsers<br>(e) meaningful automated verification: unit, round-trip and browser |

## How

Slices, with disjoint file ownership; the orchestrator integrates.

| Slice | Content |
| --- | --- |
| **A — Rich text** | Extend `@three-acts/content` body format to a documented safe Markdown subset (backward compatible: bare URLs still autolink, a single newline is still a line break). Web `Prose` and CMS preview render from the same AST. TipTap editor in the CMS with exact doc↔body conversion. `format: "rich-text"` registry flag. |
| **B — Lists and peripheral polish** | Reference labels in the table; status and readable titles in the record-list pane; page-list status labels; `TagInput` atom; settings content width; login alignment. |
| **C — Computed reading time** | Registry-driven, set by the API and mock adapter on save (orchestrator). |
| **D — Composition and autosave** | Split `useCmsWorkspace` into providers/hooks with a state/actions/meta interface. Compound `RecordEditor`. Serialized debounced autosave for existing records. Contextual publish actions. Revert-to-live. Registry-driven preview capability. |
| **Then** | Integration, then the full browser workflow suite on the REST/file backend, then independent functional, visual/UX and code reviews. Fix and re-verify until the pass condition holds. |

## Proof

Each item needs direct evidence:

- `npm test`, `typecheck`, `lint` and the CMS and web builds pass.
- **Round-trip property tests for the body format:**
  - `parse(serialize(parse(x)))` deep-equals `parse(x)`;
  - `serialize(parse(x))` is idempotent;
  - no HTML is ever emitted unescaped.
- Browser scripts on REST/file backend (1440×1000 and 390×844):
  - formatted article create → autosave → reload → preview → queue → publish;
  - the public content route and an Astro build render the formatting;
  - reference names in the table; tag tokens persist;
  - contextual actions per status; revert-to-live;
  - settings width and status labels;
  - round-1 async-race, settings-race, import, publication and unpublish scripts re-run on the refactored code.
- Keyboard-only pass over toolbar, link popover and overlays. Reduced-motion check.
- Independent reviewers score areas 7–9 from screenshots and code. A functional reviewer scores areas 1–6 from evidence.

**Stall budget:** three distinct failed approaches on the same defect class, or a disproven assumption (for example, TipTap cannot round-trip the format exactly), triggers a strategic reset with a fresh reviewer.

## Independent definition review — accepted revisions (binding)

A separate reviewer challenged this contract. These changes are binding.

### Rich text (A)

- **Never dirty on open.** The editor emits changes only on real user transactions, and the stored string is kept until the user edits.
- **Proof:** opening every seeded article, FAQ and product body produces zero writes and leaves `publishStatus` unchanged.
- **Golden corpus.** Every current seed body must render identically through the old and new renderers. The one intentional exception: backtick spans become `<code>`.
- `serialize(parse(x))` keeps bare URLs bare. A single newline is a first-class hard break. `_` is always literal, so `queued_to_publish` stays intact; italics use `*` only.
- **Escaping tests:** `*`, `_`, a literal `##`, a leading `- `, and `<script>`.
- **Link safety, applied at paste, at set-link and at the shared renderer:**
  - `href` scheme allowlist: `http`, `https`, `mailto`, and site-relative `/`;
  - `javascript:` and `data:` are rejected;
  - external links get `rel="noopener noreferrer"`.
- **Plain-text consumers** use a shared `bodyToPlainText`: FAQ JSON-LD and the product meta fallback.
- **Pasted images** are refused with a visible message.
- **TipTap is lazy-loaded** and its chunk size is recorded.
- **Feasibility gate.** The converter and corpus tests come first. If an exact round trip proves infeasible, fall back to a toolbar over a textarea with live preview, and record the reset.

### Autosave (D)

- **Refactor first, then autosave.**
- **Characterisation.** The round-1 async and settings race scripts are evidence on the original hook, and must pass again after the split.
- **One owner for session refs** (`currentView`, `viewGeneration`, in-flight). Use selector hooks rather than many contexts.
- **Scope.** Autosave applies only to editable records in publish-workflow collections, where saving can never change the live site. Data and settings collections keep explicit Save.
- **Save queue:**
  - saves are serialised and coalesce to the latest draft;
  - keystrokes made mid-flight are preserved (`mergeRecordResponse`);
  - a conflict pauses autosave;
  - a failure keeps the dirty state and offers retry;
  - pending edits are flushed before navigation, status actions and unmount.
- **The UI states the live effect.** For example, "Draft changes — live site unchanged", with revert-to-live.

### Computed reading time

Recomputed only when its source changes, so an untouched save never changes the value and never flips the status (done; `computed.test.ts`).

### Additional scope

- A warning when the slug of a live record changes, with a pointer to Redirects.
- Revert-to-live covers every field type.
- `beforeunload` is kept.

### Scoring hardening

- Every criterion score cites screenshot, script or `file:line` evidence.
- Reviewers get the raw rubric and run the app themselves. They may lower scores, never raise them.
- **Pass** additionally requires zero open P1 (data loss, safety, blocked task) and zero open P2 (material friction on a core workflow) defects.
- The axe-core scan through Playwright feeds area 8. Bundle size feeds area 7.
- Tests named as evidence must fail when their feature is reverted; spot-check at least one per slice.
- Not verifiable locally, and disclosed: a hosted Supabase pass.

### Verification commands

- `npm test`
- `npm run typecheck`
- `npm run lint`
- `npm run build:cms`
- `npm run build:web` with `CONTENT_SOURCE=api` against the REST/file API
- `npm run schema:diff -w @three-acts/api`

### Prerequisites done before slices fork

- `format: "rich-text" | "tags"` and `computed` in `types.ts`.
- Registry flags: `articles.body`, `faqs.answer` and `products.description` are rich text; `articles.tags` is tags; `articles.readingTime` is computed.
- `computed.ts` with tests; `isReadOnlyField` covers computed fields; applied in the API `buildRecordValues` and in mock save/create/import.
- **Result:** 417 tests pass, typecheck is clean, and `schema:diff` shows no changes.
