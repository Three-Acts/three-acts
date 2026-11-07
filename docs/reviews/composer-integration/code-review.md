# Independent code review: composer data integration

**Verdict: PASS for the reviewed data-layer source.** No material blocker remains in the assigned merge scope after the fixes below. This is a source review; I did not independently run tests, typechecks, builds, or browser workflows. Refer to the parent integration report for those results.

## Reviewed contracts

- Typed `reference` fields store record IDs and are validated against the target collection on create, save, system writes, import, queue, and publish in the API service. Mock writes and lifecycle transitions use the same existence rule. The documented delete behavior is intentional: deleting a target can leave a resolvable missing reference for editors to clear or replace; the store has no cross-collection transaction or foreign key.
- Local `PrimitiveField.reference` remains a separate slug/value-backed choice source. It does not become a typed foreign key, and `assertReferencesKept` still protects values used by those references when a record is saved.
- Object and repeated-object values remain JSON text with stable item IDs. Read-only child values are preserved by item identity across reorder and stripped from new editor-created/imported items. Top-level read-only/computed values are also protected on mock creation.
- API queue and publish paths complete required-field, typed-reference, and uniqueness preflight before mutation. The mock queue path now awaits async validation for the whole selection before changing statuses; mock publish preflights queued records before promotion.
- New `markdown` values follow string and required-field validation while retaining source text. Nested validation errors are routed to the owning object field so the UI can display the group error once.

## Review findings fixed during integration

- The mock queue path initially put `await` inside a synchronous validation callback. It now uses an async record-validation helper and completes all checks before mutation.
- Mock create/import initially preserved caller-supplied nested read-only values. These paths now strip protected values for new records; mock create also excludes top-level protected fields.
- Required `markdown` fields initially fell through validation. They now use the required string path.
- Nested child errors initially exposed ambiguous leaf keys. They now surface at the owning object field; the UI renders the group-level error once.
- Base UI Select can reconcile a removed selection to its original `initialValueRef`, which can be the explicit empty string, so ignoring only `null` was insufficient. The final fix keeps every target option mounted and registered, marking sibling-selected choices hidden and disabled rather than removing them from the list. Base UI's list navigation skips hidden elements and disabled items; the selected target remains visible in its own control, and the explicit empty option remains the user-facing clear action (`""`). This stabilizes option identity during sibling reorder without a focus-dependent workaround.

## Known limits

- Nested `unique` fields are unsupported: they have no database index or cross-record uniqueness enforcement. The schema documentation now says not to declare them. Existing top-level unique checks remain in place.
- Typed references are validated before writes/publication, but deletion or a concurrent target deletion can leave a dangling ID. This is documented and surfaced as a missing target in the editor.
- The local slug-reference guard scans the existing top-level named-reference metadata. The current registry uses that metadata only at top level; typed references inside composed objects use the separate ID-based validation.

