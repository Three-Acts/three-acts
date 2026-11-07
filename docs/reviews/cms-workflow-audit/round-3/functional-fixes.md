# Round 3 functional fixes: N7, N8, N10, N11

## Changes

- **N7 — untouched New records:** use tab-scoped `sessionStorage` plus a Web Lock per open record. Editors take shared claims; abandoned-record cleanup requires an exclusive claim available immediately, then re-reads the record and compares `modifiedAt` and live state before deletion. A duplicated tab cannot clone the lock. A second ordinary tab that opens the placeholder also holds a shared claim, preventing the creator's cleanup from deleting its record. Same-tab navigation still removes an untouched placeholder. When Web Locks are unavailable, in-session navigation cleanup remains available; reload cleanup is skipped conservatively.
- **N7 — deleted record recovery:** a terminal `not_found` save pauses autosave and reports `saveIssueKind: "missing"`. The session action `saveAsNew()` creates an unpublished copy from the current values. It re-reads the latest draft after delayed create/list operations, preserving edits typed during either request. The UI wiring uses this state/action to offer recovery rather than Retry.
- **N8 — queued revert:** response merging now lets an explicit status save take the server's status while still merging field edits entered during the request. This applies to record-session saves and the settings-record hook.
- **N10 — required data values:** REST and mock saves enforce required fields for collections without a publish workflow. Editorial drafts can remain incomplete. REST and mock data imports validate the full batch before inserting any records.
- **N11 — redirect default:** `redirect-rules` declares `createDefaults.statusCode = "301"`. API and mock record creation apply registry defaults before computed fields, so the resulting `permanent` value is `true`.
- Bulk refusal state can carry field details to an opened record; the session setter applies a pending status issue when that record loads.

## Verification

Focused command:

```sh
npx tsx --test apps/cms/tests/untouched-new.test.ts apps/cms/tests/record-session.test.ts apps/cms/tests/lifecycle-validation.test.ts apps/cms/tests/record-source.test.ts apps/cms/tests/records-registry.test.ts apps/cms/tests/save-state.test.ts apps/api/api/_lib/cms/lifecycle-validation.test.ts
```

Result: **39 tests passed**. Coverage includes same-tab reload cleanup, an edited placeholder, duplicated-tab cleanup protection, an ordinary second editor opening the New row, queued-to-live revert, delayed `saveAsNew()` create and list calls with edits typed during both, terminal missing-record state, required data save/import rejection with no partial insert, continued incomplete editorial drafts, and direct API/mocked redirect creation as permanent 301.

Also passed:

```sh
npm run typecheck -w @three-acts/cms
npm run typecheck -w @three-acts/api
```

After the integrated Node 24 run exercised native Web Locks, cleanup was updated to await release completion before requesting its exclusive claim. The original deletion assertion remains unchanged. Re-run:

```sh
npx tsx --test apps/cms/tests/workspace-loop2.test.ts apps/cms/tests/untouched-new.test.ts
```

Result: **15 tests passed**, including the previously failing untouched-New navigation cleanup assertion. CMS typecheck passed again after the lock handoff change.

The independent browser replay and frozen-build checks are tracked by the orchestrator; this focused log does not claim those checks.

## Follow-up: Duplicate and required data fields

The integrated browser run exposed that Duplicate used the CSV import API. Since data imports are completed writes and enforce required fields, this rejected the intentionally blank unique Code in a discount-code copy. Duplicate now uses the ordinary `createRecord` placeholder path; its existing save/discard guard, saved-value source, title suffix, and unique-field clearing remain intact. A real mock-backend regression proves Duplicate creates the blank-Code draft, while explicit Save and CSV import still reject it.

```sh
npx tsx --test apps/cms/tests/duplicate-required-data.test.ts apps/cms/tests/record-session-switch.test.ts
```

Result: **13 tests passed**. The browser `switch-integrity.js` replay is pending the orchestrator's candidate rebuild.
