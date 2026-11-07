# Supabase snapshot verification — 6 November 2026

The prior Supabase adapter did not persist live snapshots. This slice adds the
working/live boundary already used by the local providers without changing the
CMS/public wire format. No hosted database, credentials or deployment were used.

## Executed automated checks

`npx tsx --test apps/api/api/_lib/cms/supabase-store.test.ts`: **7 passed**.

- Draft save keeps the original live title and uses a conditional timestamp.
- Operational patches update only their snapshot keys, retaining private title edits.
- Public search/sort addresses JSON snapshot fields and returns snapshot values.
- A failed conditional write returns conflict without overwriting the snapshot.
- Publication calls the per-table atomic RPC; draft status preserves the snapshot;
  explicit unpublish writes null.
- Generated SQL includes additive JSONB storage, published-only backfill,
  restricted SECURITY INVOKER publication and stable migration snapshots.
- A fake PostgREST server capped at 200 rows returns all **1,003** records through
  both editor and live queries; the last invalid queued title remains available
  for service preflight rather than disappearing beyond a response cap.

The fake transport uses the installed Supabase SDK's real query serialization;
it does not make network requests. This proves the adapter contract and query
shape, not hosted policy/configuration behavior.

## Executed PostgreSQL checks

Created a disposable local PostgreSQL cluster in `/tmp/three-acts-snapshot-pg`,
listening only for the local verification on port 55486. Generated the prior
schema by rendering current table/constraint/timestamp-trigger definitions with
the new snapshot column excluded. Inserted two fixture articles **before** the
migration: one `published` title `Original live`, one private `draft`.

Applied the generated migration with `psql -v ON_ERROR_STOP=1`. Ran
[rollback assertions](../../../apps/api/schema/verify-published-snapshots.sql):

1. Existing published row was backfilled with `Original live`.
2. Existing draft snapshot remained null.
3. `anon` had no function execution privilege; `service_role` did.
4. Editing the working title/status retained `Original live` in the snapshot.
5. Queue then `cms_publish_articles()` returned **1**, captured `Private revision`
   and changed that row to `published`; the unqueued draft remained private.
6. Explicit unpublish cleared the snapshot and excluded the row from live queries.
7. All assertions completed and the test transaction rolled back.

Reran the migration and the full generated schema against the same database:
both completed without errors. `npm run schema:diff -w @three-acts/api` returned
`-- No schema changes.` after generating the migration/snapshot artifacts.

The committed SQL assertions expect the two named migration fixtures above in a
disposable database. They are not a command to run against production data.

## Sources and security review

Fetched [Supabase changelog](https://supabase.com/changelog.md); current entries
relevant to the environment include the CLI v3 local-default change, but this
work uses the repository's existing schema generator and `psql`, not hosted CLI
commands. Confirmed current [update](https://supabase.com/docs/reference/javascript/update),
[RPC](https://supabase.com/docs/reference/javascript/rpc), and
[select response-cap](https://supabase.com/docs/reference/javascript/select) contracts.

The new functions do not elevate privileges or introduce public client keys,
views, storage policies or JWT authorization. They retain the API's existing
server-only service client and table/RLS access model. Their execution grant is
restricted to the API role and database owner. Apply the additive migration
before the new adapter during a quiet editorial window; review actual hosted
RLS/table grants separately when configuring a deployment.

## Remaining limits

No hosted Supabase project was tested or changed. Existing draft/queued rows
without a historical snapshot cannot have their former live content recovered
from working columns; migration intentionally keeps them private. Multi-collection
publication remains a service preflight followed by per-collection mutations,
not a cross-table database transaction; concurrent remote edits are not proven
serializable by these tests.
