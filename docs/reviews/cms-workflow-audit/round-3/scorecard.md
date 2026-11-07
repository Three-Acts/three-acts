# CMS scorecard — round 3

7 November 2026. This supersedes the supplied screenshot and the earlier round-1 verdict. The [fixed rubric](../round-2/contract.md) uses five criteria per area, each scored 0 / 1 / 1.5 / 2. Every area must reach 9.0, the equally weighted mean must reach 9.0, and there must be no open P1/P2 findings. User direction: **11.5px UI, larger article content, dense spacing**.

The implementation is local. Final frozen build: `index-CGAAn2zU.js`, with `rich-text-editor-DLIdLAYz.js`, built from the current source. The user-facing dev CMS runs at http://localhost:5204 with isolated audit data.

| Area | Screenshot baseline | Final score | Independent evidence |
| --- | ---: | ---: | --- |
| Authoring & recovery | 8.0 | **9.5** | [Functional review](functional-review.md): creation, rich text, validation, autosave/races, recovery, duplicate/delete and keyboard save |
| Organization & bulk | 9.5 | **10.0** | [Functional review](functional-review.md): navigation, search, filtering, sorting and safe bulk actions |
| Media & relationships | 9.5 | **10.0** | [Functional review](functional-review.md): media types, alt/gallery, named/missing references and tags |
| Publishing safety & clarity | 8.5 | **9.0** | [Functional review](functional-review.md): snapshots, validation, contextual actions, failure/retry, unpublish/revert |
| Import/export | 10.0 | **10.0** | [Functional review](functional-review.md): mapping, feedback, row errors, selected/view exports and rich-body round trips |
| Settings & SEO | 9.0 | **10.0** | [Functional review](functional-review.md): site/page editing, previews, structured data and navigation |
| Visual design & craft | 8.0 | **10.0** | [Interface review](interface-review.md): typography, dense alignment, controls, responsive states and motion |
| Interaction UX & accessibility | 7.5 | **10.0** | [Interface review](interface-review.md): discoverability, keyboard/focus, recovery, compact tasks and terminology |
| Code quality & composability | 6.0 (stale) | **9.5** | [Code review](code-review.md): Base UI, compound parts, focused state/actions, shared contracts and verification |

**Overall: 9.78/10 (88.0 ÷ 9). PASS: every area is at least 9.0, with zero open P1/P2 findings in the scoped local workflow.** Screenshot mean was 8.44, with its code score explicitly stale. Current code baseline was independently re-evaluated before changes; no claim is made that all structural improvement happened in this single pass.

## Concrete improvements

- Protected active New records across tabs and corrected queued Revert status for records and settings.
- Added truthful deleted-record recovery, preserved in-flight typing, and kept invalid operational saves/imports from succeeding.
- Made redirect defaults consistent and restored Duplicate as an editable placeholder with later required-field validation.
- Retained link selection through formatting, popover focus and unsafe-URL correction; corrected the empty-slug hint.
- Refined compact validation navigation, title visibility, media focus, keyboard preview scrolling, forced-colour states, touch targets, terminology and focus restoration.
- Forwarded ordinary DOM props/refs through compound components while retaining semantic Base UI composition; hardened verification so returned FAIL assertions fail the run.

## Verified scope and remaining limits

See [execution evidence](evidence.md) and the [Webflow comparison](benchmark.md). All 22 default browser workflows have passing evidence across the integrated run and targeted replays; failed initial runs are retained. The final source passes 579 automated tests, lint/typechecking and the CMS build. A real API-backed public build generated 120 pages; 10 checks verify the newest published article's HTML.

Three minor functional limits remain and are reflected in scores: closing the only tab of an untouched New item may leave a blank placeholder; private draft saves update the public modification timestamp while preserving live content; a failed queue action is retried through the same action rather than a separate Retry button.

The scores apply to the agreed editorial workflow, not universal Webflow feature parity. Scheduled publication, localization, roles/comments, relational multi-reference, inline body images and CSV update-by-ID remain explicit scope gaps. Webflow ease of use is compared against official documented flows, not a timed live study. Hosted Supabase, production deployment, native screen-reader speech and physical-device/browser-engine coverage are not claimed. No hosted data, deployment, commit or push was performed.
