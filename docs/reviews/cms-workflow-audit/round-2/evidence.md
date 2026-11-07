# Round 2 evidence index

The verification record behind [the scorecard](scorecard.md). Paths are relative to the repository root unless absolute.

## How to reproduce

### 1. Start a disposable stack (separate shells)

```sh
# API, file-backed store, any login accepted
cd apps/api && PORT=5195 CMS_DATA_BACKEND=file CMS_STORAGE_BACKEND=file \
  CMS_DATA_DIR=/tmp/three-acts-cms-r2-final PUBLISH_TOKEN=local CMS_AUTH_MODE=open npx tsx watch scripts/dev-server.ts

# CMS against the REST backend
cd apps/cms && VITE_CMS_BACKEND=rest API_ORIGIN=http://localhost:5195 npx vite --port 5194
```

### 2. Repository checks

```sh
npm test
npm run typecheck
npm run lint
npm run build:cms
npm run schema:diff -w @three-acts/api
```

### 3. Browser workflows

These run headless with the installed Chrome via `playwright-core`.

```sh
npm run test:browser                        # every script; article-workflow (last) promotes the articles queue
npm run test:browser -- autosave focus      # scripts whose name matches
```

### 4. Public site from the API

```sh
cd apps/web && CONTENT_SOURCE=api CONTENT_API_ORIGIN=http://localhost:5195 npx astro build --outDir <dir>
```

## Browser scripts (`docs/reviews/cms-workflow-audit/round-2/browser/`)

| Script | What it proves |
| --- | --- |
| `never-dirty.js` | Opens every article, FAQ and product (≈107 records): 0 writes, statuses and `modifiedAt` unchanged |
| `article-workflow.js` | Covers the whole new-article lifecycle (23 checks). Writing: new article → rich body via shortcuts, input rules, toolbar and ⌘K link, with a `javascript:` link rejected → cover with alt text → author by name → tag tokens. Saving: autosave → stored Markdown subset and computed reading time → reload re-renders. Publishing: Preview → refused queue names the field → queue → promote → public route serves the formatted body |
| `autosave.js` | Autosave: one PUT per burst, mid-flight typing kept, failure → Retry with backoff, conflict pause, navigation flush, never two concurrent PUTs |
| `status-validation.js` | A refused queue keeps "Saved"; the banner names every field; inline errors and Show field; a duplicate slug shows as an inline error with no retry promise |
| `publish-actions.js` | Contextual actions for each status; a draft of a live record leaves the public route unchanged; Revert to live restores every field type |
| `settings-publish.js` | Site and page settings: Save makes a draft, Queue / Move to draft / Revert work, ⌘S works anywhere |
| `bulk-refusal.js` | A refused bulk queue names each failing item; "Queue the N others" queues only the valid ones |
| `switch-integrity.js` | Duplicate with a pending edit keeps it; navigating mid-upload waits and saves |
| `reference-replace.js` | Replacing an unavailable reference stores the chosen record (fails on the pre-fix build, passes after) |
| `focus.js` | Tab order, the skip link, focus after New / open / queue / delete / back |
| `small-screens.js` | 390×844 and 720×500 writing area, compact header, no horizontal overflow |
| `editor-layout.js`, `editor-parts.js` | List pane status and readable titles, reduced motion, compound toolbar and editor parts |
| `async-races.js`, `settings-races.js`, `publication.js`, `unpublish.js` | Round-1 race, publication-failure and unpublish suites, re-run on the refactored code |
| `review-*.js`, `final-*.js` | The independent functional reviewers' own scripts |

## Outputs

- **Final integrated run:** `output/playwright/cms-audit-r2/orch/final-suite.log` — 17/17 scripts in one run on a freshly seeded store.
- **Public build:** `output/playwright/cms-audit-r2/orch/public-build-results-final.json`. The Astro build from the API produced 166 pages. The formatted article renders `strong`, `em`, `code`, `h2`, lists, quote, and safe links with `rel="noopener noreferrer"`; there is no `javascript:`; alt text is present; FAQ JSON-LD answers are plain text.
- **Screenshots and logs by slice:**

  | Folder under `output/playwright/cms-audit-r2/` | Slice |
  | --- | --- |
  | `a-rich-text/` | Rich text (A) |
  | `b-lists/` | Lists and polish (B) |
  | `d-composition/` | Composition and autosave (D) |
  | `e-presentation/` | Presentation (E) |
  | `orch/` | Orchestrator integration |

- **Independent reviews:**

  | Review | Files |
  | --- | --- |
  | Code | [`code-review.md`](code-review.md) → [`code-review-final.md`](code-review-final.md) |
  | Interface | [`interface-review.md`](interface-review.md) → [`interface-review-final.md`](interface-review-final.md) |
  | Functional | [`functional-review.md`](functional-review.md) → [`functional-review-final.md`](functional-review-final.md) |

  Screenshots are under `output/playwright/cms-audit-r2/review-*`.

## Mutation spot-checks (tests fail when the feature is reverted)

| Reviewer | Mutations | Result |
| --- | --- | --- |
| Code review 1 | conflict pause, link allowlist, reading-time keep, baseline guard | 4/4 caught |
| Final code review | duplicate flush, load waits for saves, validation collector, bulk refusal, import existing-slug check, multi-field refusal | 6/6 caught |
| Builder A | `javascript:` allowlist | 4 tests across 3 suites fail |
| Builder D | refresh guard, serialisation, debounce, session switching | each caught |
| Orchestrator | `reference-replace.js` | fails on the frozen pre-fix build (:5196), passes after the fix |

## Not verified locally (disclosed)

- **Hosted environment:** hosted Supabase and a real deploy or rebuild. The publish deploy step is stubbed to a 503 for the failure and retry path.
- **Devices and assistive technology:** real phones with on-screen keyboards, screen-reader speech, Firefox and Safari, and true browser zoom (200% was emulated).
- **Webflow comparison:** documentation-based; there was no live Webflow session.
