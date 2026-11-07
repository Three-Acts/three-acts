# Editorial CMS benchmark

Research date: **6 November 2026** (Africa/Johannesburg client date). Applicability is fixed during Define, before implementation acceptance. Read this with [the contract and scoring rubric](contract.md); this document does not award completion scores.

## Method and limits

The functional benchmark directly compares the existing Three Acts CMS contract and source with current official Webflow CMS documentation. The supplied Fernando Rojo talk was checked using the video's original-English automatic captions. Base UI guidance comes from its official documentation.

**Webflow ease of use is a documentation-based comparison.** No live Webflow Designer session was exercised in this research. Statements about relative friction are reasoned expectations to test, not measured Webflow task times or user-study results. Three Acts browser evidence and final scores belong in the implementation evidence report. Source presence alone does not establish that a workflow works.

The old [8 October assessment](../2026-10-08-cms-editor-webflow-assessment.md) describes a broader Designer implementation and is historical context, not proof that those surfaces exist in the current checkout.

## Frozen applicability

The current product is a small-brand editorial workspace backed by a developer-owned collection registry. Daily content work covers articles, authors, categories, covers and other media, SEO/settings, publishing, bulk operations and CSV. These are required: safe draft authoring and recovery, meaningful validation, named relationship selection, find/filter/sort, clear selection scope, import/export integrity, publishing feedback and an **article preview before publication**. Preview is necessary to close the existing author-review loop even though a full visual page builder is outside the current product.

The public article model stores plain text with blank lines separating paragraphs, `##` headings, `-` lists and automatic URL links. The input editor did not expose these supported conventions clearly. Changing it into a rich document requires a new serialization, sanitization and rendering contract. A preview of that model is required now; rich formatting remains a real Webflow feature gap, rather than an implied implementation or parity claim.

Scheduling, schema editing in the UI, localization, enterprise access controls, collaborative review/comments and visual page composition remain actual coverage gaps. No repository evidence establishes them as current daily requirements for this single-brand setup. They are recorded below and excluded from the **workflow-scoped** acceptance score, not described as equal capability. If workflow evidence reveals one is necessary, reopen Define instead of relabeling the gap after scoring.

There is no automatic claim of immediate publishing parity: Three Acts publishes through its static-site rebuild pipeline. Its queue/rebuild behavior must be intelligible and reliable. A local test cannot prove a production deployment. Archive and import-by-ID updating are also separate Webflow capabilities; current retained drafts and create-only imports must be named honestly.

## Feature coverage matrix

This table preserves the input benchmark checkpoint. “Present in source” was provisional; “pending” described work needed then. Read final verified outcomes in [the scorecard](scorecard.md) and [workflow evidence](evidence.md); the retained platform limitations still apply.

| Capability | Webflow benchmark | Three Acts source/input state | Applicability and required resolution |
| --- | --- | --- | --- |
| Create, edit, duplicate | Structured Collection items with draft creation [W1] | Registry-driven editor; create/duplicate and explicit Save paths present | Required. Prove realistic article save/reopen, duplication and validation. |
| Saved state and recovery | Existing edits autosave into draft [W2] | Explicit saving, dirty state and guarded navigation present | Required outcome is protected work and clear feedback. Autosave itself is a difference; test explicit save, keyboard save, discard and recovery. |
| Draft/live separation | A live item can have held draft changes [W3] | `values` and `liveValues` with publish states | Required. Prove draft saves do not alter published snapshots. |
| Publication controls | Immediate, queued, unpublish and archive choices [W2] | Queue/status actions and site deploy orchestration; confusing draft/unpublish overlap needs audit | Required. Prove queue validity, scope, status distinction, failure and retry. Immediate item publishing without rebuild is not equivalent. |
| Article preview | Content editor can preview the Collection page [W4] | No demonstrated draft article preview at input | Required improvement, pending implementation and browser proof. Label any content-only preview accurately; do not claim exact live-layout parity. |
| Scheduling | Future publication for eligible never-published items [W1] | No scheduling field/service | Actual gap; no current timed-release workflow evidence. Excluded from daily acceptance and retained in coverage report. |
| Archive | Retains items in CMS while removing them at next publish [W2] | No archived state in current publish model | Actual gap. Retained draft/unpublish is a different workflow; do not label it Archive. |
| Search, filters and sorting | Search, status/date filters and sortable fields [W1] | Search present; useful status filters and sorting pending | Required. Test combined constraints, no results, reset and deterministic ordering. Date filters remain separately documented if absent. |
| Table customization | Pin supported fields; paginated collection display [W1] | Registry-defined columns; no demonstrated pin UI | Fixed columns fit current registry, with responsiveness required. Arbitrary pinning remains a coverage gap. |
| Bulk operations | Range/visible selection and bulk lifecycle/export [W1] | Selection, bulk deletion/status and export present | Required. Prove visible selection scope and error feedback; prevent accidental hidden-item actions. |
| Author/category references | Reference fields link Collection items [W5] | Article fields and related collections exist; metadata/selectors under improvement | Required. Human-readable choices, missing-reference handling and backend validation need proof. |
| Multi-reference | Associate multiple items; chosen order controls display [W6] | No generic multi-reference field contract | Actual feature gap; current article author/category are single references and tags are plain text. Do not claim multireference parity. |
| Media and metadata | Typed images/files and rich text media [W5, W7] | Image/gallery/file/video/link controls, alt metadata and persistence tests present | Required current controls. Test upload, replace/remove, alt text, ordering and saved round trip. |
| Rich document editing | Headings, formatting, lists, links and media; rich paste [W7] | Plain-text textarea; public renderer already supports headings, lists and automatic links | Actual gap. Retain current safe public model; do not claim formatting parity or render untrusted HTML to close a checkbox. |
| CSV create import | Mapping, item preview, row skipping and errors [W8] | Parsing/mapping and import path present | Required. Validate mapped typed values, show row errors and preserve dialog state on failures. Row skipping/full item-preview parity is separate if not added. |
| CSV update import | Exported Item IDs can match and update existing items [W8] | Current import contract creates records | Actual gap. Current workflow must explicitly say create-only; never imply re-import updates. |
| Full/selected CSV export | Entire or selected Collection exports [W8] | Export path present, selection/full behavior requires verification | Required. Inspect downloaded values and typed round trip; protect spreadsheet formulas without corrupting application data. |
| Page SEO and assets | Content editor can edit SEO/Open Graph and media [W4] | Site/page settings and previews present | Required. Test save/reopen, fallbacks, structured metadata and navigation safety. |
| Schema UI | Designer can create Collections/change schema; content editor cannot [W9] | Schema is developer-owned shared registry | Actual platform gap; no schema authoring UI required for daily content editors. Preserve shared validation/provider boundaries. |
| Access and collaboration | Roles plus enterprise/partner collection restrictions; commenting/review [W9, W10] | CMS authentication and collection capabilities, no equivalent granular team UI demonstrated | Actual gap. Do not imply multi-user conflict resolution, approvals or collection RBAC. Assess current failure/stale-state safety separately. |
| Localization | Webflow supports localized Collection import/export views [W8] | No locale-aware content contract | Actual gap, excluded because current content is a single locale. |
| Visual page construction | Webflow combines content editing with broader design surfaces [W4] | Current audited scope is a structured CMS | Outside daily CMS acceptance; no claim of full Webflow Designer parity. |

## Ease-of-use hypotheses to test

Webflow's documented path creates a draft, saves edits automatically and offers preview/publish alongside the item. Three Acts should minimize the extra memory burden of explicit Save: show persistent state, protect navigation, support keyboard save, and let an editor preview without publishing. Named references should remove slug lookup. Search/filter/sort should make common content tasks visible without exposing developer configuration. These hypotheses need actual Three Acts task evidence and independent review.

Publishing language must describe the static build accurately: saving a record, queueing it, updating published data and making a rebuilt site live are different events. A polished status message cannot substitute for the corresponding outcome.

## Composition and interaction references

Rojo demonstrates splitting a growing configuration-heavy composer into provider, frame, input, footer and action parts at [10:01](https://youtu.be/4KvbVq3Eg5w?t=601). Presets can compose common actions while preserving access to individual parts. At [14:54](https://youtu.be/4KvbVq3Eg5w?t=894), children consume a stable state/actions interface while providers own implementation. At [17:31](https://youtu.be/4KvbVq3Eg5w?t=1051), lifting the provider lets sibling previews/actions share state without passing changes upward through effects. At [19:25](https://youtu.be/4KvbVq3Eg5w?t=1165), state implementations can change behind that interface. These are verified talk themes, not a requirement to add context to every simple component. Reference: [Composition Is All You Need](https://youtu.be/4KvbVq3Eg5w).

[Base UI composition](https://base-ui.com/react/handbook/composition) uses `render` to combine parts with custom components; custom parts must forward refs and spread props. Review wrappers for preserved semantics, handlers, refs and an escape hatch for composition. [Base UI animation](https://base-ui.com/react/handbook/animation) documents state attributes and recommends transitions for smoothly interruptible changes. Inspect interruption and reduced motion through actual controls. [Base UI accessibility](https://base-ui.com/react/overview/accessibility) supplies keyboard/focus mechanics, while application authors remain responsible for visible focus, contrast and accessible names. At baseline the CMS used the deprecated @base-ui-components/react release candidate. The completed CMS now uses @base-ui/react 1.9.0; installed APIs, error handling, focus and motion were rechecked on the stable build. The public app retains its existing separate dependency.

## Official Webflow source index

- **W1 — [Collection items overview](https://help.webflow.com/hc/en-us/articles/33961289539347-Collection-items-overview):** creation, search/filter/sort, field visibility, bulk management, scheduling conditions.
- **W2 — [Save and publish Collection items](https://help.webflow.com/hc/en-us/articles/33961230697107-Save-and-publish-Collection-items):** autosave, draft/live behavior and publication options.
- **W3 — [Publishing with the CMS API](https://developers.webflow.com/data/docs/working-with-the-cms/publishing):** staged/live separation and status mapping. Scheduling is not controllable through the CMS API.
- **W4 — [Edit site content as a content editor](https://help.webflow.com/hc/en-us/articles/33961251014931-Edit-site-content-as-a-content-editor):** simplified content surface, preview, media, SEO; same-content concurrent edits are last-write-wins.
- **W5 — [Collection fields](https://help.webflow.com/hc/en-us/articles/33961390084499-Collection-fields):** supported field types and relationships.
- **W6 — [Multi-reference Collection field](https://help.webflow.com/hc/en-us/articles/33961260360083-Multi-reference-Collection-field):** multiple relationships and ordering.
- **W7 — [Rich text element overview](https://help.webflow.com/hc/en-us/articles/33961256808467-Rich-text-element-overview):** supported long-form content, formatting and paste behavior.
- **W8 — [Import/export CMS content](https://help.webflow.com/hc/en-us/articles/33961290794771-How-do-I-import-content-into-the-Webflow-CMS):** mapping, previews, item-ID updates, error reports, selective export and data-format limits.
- **W9 — [Site roles and permissions](https://help.webflow.com/hc/en-us/articles/41015796747667-Site-roles-and-permissions):** designer/content editor distinctions and review capabilities.
- **W10 — [CMS collection-specific access](https://help.webflow.com/hc/en-us/articles/43696365862803-CMS-collection-specific-access):** restrictions available on specified Enterprise plans/partners.

Local source references: [registry](../../../packages/cms-schema/src/registry.ts), [record editor](../../../apps/cms/src/components/editor/record-editor.tsx), [workspace state](../../../apps/cms/src/hooks/use-cms-workspace.ts), [import dialog](../../../apps/cms/src/components/import/import-dialog.tsx), [public article view](../../../apps/web/src/views/blog/BlogPostPage.tsx). These paths describe the inspected implementation, not completed browser acceptance.
