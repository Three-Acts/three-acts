# CMS workflow audit — contract and rubric

Defined 6 November 2026 before implementation. Goal: improve the existing Three Acts editorial workflow, benchmark functionality/coverage/ease of use directly against Webflow CMS, and verify every area and the overall experience at 9.0/10 or higher. Scores are acceptance judgments backed by observations, not claims of universal Webflow parity.

## Scope and design authority

Preserve the current neutral dark workspace, blue actions, registry, API/provider boundaries, and public content model. Refine hierarchy, readable typography, spacing, purposeful feedback and restrained interruptible motion. Test the existing small-brand workflow: articles/authors/categories, media, lifecycle, bulk work, CSV and SEO/settings. Webflow designer, localization, enterprise roles, arbitrary collection/schema editing, scheduling, and rich document rendering are benchmark coverage items; their relevance must be stated rather than silently counted as implemented. No deployment or production data changes. Preserve pre-existing main.tsx/workbench edits.

## Scoring method (fixed before changes)

Each area has five criteria scored 0–2: 0 absent/broken, 1 partial or material friction, 1.5 usable with a minor limitation, 2 complete for the scoped workflow with direct evidence. Area score is their sum /10. Overall is the equally weighted mean of all areas. Every area must be >=9.0; averaging cannot hide a failing area. A major reproducible workflow/data-safety/accessibility defect caps the affected area at 6.0. Missing evidence is unverified, never an automatic pass. Independent review must challenge visual and UX scores.

| Area | Five criteria (each /2) | Required evidence |
| --- | --- | --- |
| Authoring and recovery | create/edit/duplicate; draft-safe saves; required/unique validation; dirty/discard/conflict recovery; clear save state and keyboard save | browser create-edit-save-reopen and alternate/error paths, backend regression checks |
| Organization and bulk UX | collection navigation; search/no-results; status filtering; useful sorting; transparent safe bulk selection/actions | browser search/filter/sort/select/action and selection visibility checks |
| Media and relationships | typed image/file handling; alt text/gallery ordering; author/category choice; existing/unknown reference handling; persistence and error feedback | browser media/reference round trip plus persistence tests |
| Publishing safety and clarity | live snapshot preservation; queue validation parity; explicit publish scope; progress/failure/retry; unpublish distinction | regression tests plus browser draft/queue/review/failure workflows; live deployment explicitly excluded |
| Import/export | CSV parsing/mapping; valid import feedback; row-level failure clarity; selection/full export; round-trip field integrity | browser CSV fixture import and downloaded export, automated parsing/validation tests |
| Settings and SEO | site settings; page selection/edit/save; SEO previews/fallbacks; structured metadata validation; navigation safety | browser settings/page/SEO round trip and error/dirty paths |
| Visual design and craft | hierarchy and typography; spacing/density/alignment; coherent controls/states; responsive hard states; restrained motion/reduced motion | before/after desktop and narrow renders, actual interactions and independent visual review |
| Interaction UX and accessibility | discoverable actions; keyboard/focus/overlays; status/errors/recovery; responsive task completion; clear terminology/low friction | end-to-end tasks and keyboard/viewport/reduced-motion inspection, independent UX review |
| Code quality and composability | Base UI semantics/composition; focused reusable components; state/async integrity; provider-neutral contracts; meaningful verification | independent diff review, types/lint/build/tests and component API inspection |

## Execution and proof

1. Source audit and official Webflow/Base UI/talk research; baseline actual screens and defects.
2. Independently review this contract and prioritize gaps by current editorial impact.
3. Deliver bounded slices: lifecycle/data safety, find/bulk, reference controls, authoring/recovery, visual/interaction refinement.
4. Verify through local browser workflows and existing backend implementations; use isolated data for writes. Capture fixtures, commands, assertions, screenshots and limitations in evidence.md.
5. Independent code and rendered interface review, repair findings, repeat relevant checks. Re-score each criterion from observed evidence.

Three distinct failures of the same class or a disproven material assumption trigger a strategic reset with a fresh reviewer. Never raise scores by lowering requirements. Report actual remaining limits if access prevents proof.

Starting workspace: branch main; pre-existing modified apps/cms/src/main.tsx and untracked field-controls screen/assets and output/playwright field-controls/link-field. No user changes to these files are authorized by this task.

## Independent definition review — accepted revisions

Reviewer requested explicit coverage/applicability, public-content proof, reproducible interaction modes and criterion evidence. Accepted: benchmark.md freezes coverage distinctions; plain-paragraph article preview is required. Publication proof must read local public content snapshots before draft, after draft, after promotion and after unpublish. Browser evidence targets 1440×1000 desktop, 390×844 narrow, 200% zoom equivalent, keyboard overlays/save, reduced motion and error recovery. Record task steps/friction without inventing Webflow timings; Webflow ease comparison is documentation-based unless a live session is available. Drafts may be incomplete; queue/promote enforce required fields. Each final criterion needs evidence and independent review; unverified core workflows cannot pass.
