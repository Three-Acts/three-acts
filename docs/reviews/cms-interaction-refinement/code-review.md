# Independent code review: sortable lists and reference management

**Verdict: PASS for the scoped source changes after the findings below were fixed.** I inspected drag and keyboard reorder, async upload scope, multi-reference add/replace/remove behavior, missing/corrupt values, and typed incoming relation lookup. I did not run tests or browser workflows. The parent reports 594 tests, build/typechecks, lint, and browser verification for the preceding candidate; the new malformed-data regression was added after my source finding and its run is pending. Those are integration results, not independently reproduced by this review.

## Review notes

- `SortableList` uses the same `moveValue(from, to)` operation for pointer and keyboard reorder. The source and destination indexes refer to the pre-move list; focus is restored to the destination row after the list updates. Pointer cancellation clears the gesture without committing, read-only/disabled lists reject all reorder handlers, and the list autoscrolls near the marked editor viewport edge.
- Multi-reference rows keep ordered ID arrays, use IDs as stable row keys, and exclude sibling-selected targets. Add focus is requested after async choices load; replacement/removal focus moves to a surviving row or the Add control. The explicit empty option removes a row, while saved unavailable IDs remain visible and unchanged until the editor replaces or removes them. Malformed arrays show an error and do not write a normalized empty list.
- Nested upload commits are scoped to both record identity and the source value captured when upload began. The structured control disables edits while its upload is active and drops a result if its record or source value has since changed.
- Typed incoming-reference lookup scans nested and repeated objects plus live snapshots, deduplicates source records, and uses the existing unpaginated `listRecords` contract. Load failures are surfaced with retry; malformed source values are ignored because they cannot reliably establish a target ID.

## Finding fixed during review

- Malformed object values could throw in `SortableList.getKey` before `StructuredControl`'s item-level parse-error handler ran. The key path now uses a non-throwing identity helper with an index fallback, allowing the corrupt item warning to render without changing the saved value.
- The initial fallback key could collide with a legitimate object ID matching the row index. Keys now namespace identities (`object:${id}` versus `position:${index}`), preventing React reconciliation collisions for malformed and valid rows together.

