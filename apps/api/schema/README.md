# CMS schema tooling

The source of truth for the CMS's tables is `collectionRegistry` in
`packages/cms-schema/src/registry.ts` (id, fields, system columns, naming).
Everything here is generated from it — never hand-edit generated SQL back
into the registry.

- **`npm run schema:sql -w @three-acts/api`** — prints the full, idempotent
  schema (`create table if not exists`, check constraints, partial unique
  indexes, an `updated_at` trigger, and an RLS example) for every collection.
  Safe to re-run against a fresh or an existing database.
- **`npm run schema:json -w @three-acts/api`** — prints the registry as
  plain JSON, for tools that don't want to import TypeScript.
- **`npm run schema:diff -w @three-acts/api`** — no DB connection: diffs the
  registry against the committed `schema/snapshot.json` (or an empty schema
  if that file doesn't exist yet) and prints the migration SQL to bring an
  existing database in line.
- **`npm run schema:migrate -w @three-acts/api [-- <name>]`** — same diff,
  but also writes `schema/migrations/<timestamp>_<name>.sql` and updates
  `schema/snapshot.json` to match the current registry. Prints
  `-- No schema changes.` and writes nothing if there's no diff.

**Always review generated SQL before running it** (via `psql` or the
Supabase SQL editor) — types, constraints, and destructive changes should be
sanity-checked against your actual data.

Two things the differ can't do safely, so it flags them instead of acting:

- **Destructive drops** (a removed table or column) are emitted as a
  commented-out `-- drop ...` statement with a warning — uncomment only
  after confirming the data loss is intended.
- **Renames** look identical to an unrelated remove + add of a
  differently-named table/column. The differ cannot tell them apart; if you
  renamed something, fold the generated drop/add pair into a manual
  `alter ... rename to ...` yourself.

## Published snapshots (Supabase)

The Supabase adapter now uses the same working/live split as the memory and
file stores. Before rolling out this adapter to an existing database, apply
the reviewed `20261106185716_published-snapshots.sql` migration during a quiet
editorial window, then deploy the API. No hosted migration is applied by this
repository change.

The migration adds the configured `published_data` JSONB column to editorial
tables and backfills **only records currently marked published**. An existing
draft or queued row without a prior snapshot stays private until explicitly
queued and published; a historical live version cannot be reconstructed from
working columns. Existing snapshots are never overwritten by a migration
rerun. Standard CMS reads and writes require this migration; a public read
fails rather than serving working values when snapshot storage is absent.

Each editorial table also gets a `cms_publish_<table>()` function. It promotes
queued statuses and captures their current field values in one SQL statement.
Functions use `SECURITY INVOKER`, an empty search path, and qualified table names;
execution is revoked from `PUBLIC` and granted to Supabase's `service_role` when
that role exists. The API keeps that credential server-side. Database owners
retain their usual execution rights on standalone Postgres.

Draft saves retain the previous live snapshot. Explicit unpublish clears it.
Operational site updates patch only their changed keys into the snapshot while
retaining any unrelated editorial draft. Updates are conditioned on the last
read modification timestamp to avoid overwriting a concurrent promotion/edit.
Both editor and public record lists page through response caps, with an ID tie
break, so queue preflight does not miss items beyond the server's response cap.

Verification is split deliberately: the SDK transport contract and generated
SQL have automated tests, and the migration was exercised in disposable local
Postgres with the rollback assertions in `verify-published-snapshots.sql`.
Hosted Supabase configuration, credentials, permissions and network behavior
still require deployment-environment verification. See
`docs/reviews/cms-workflow-audit/supabase-snapshot-evidence.md` for the exact
local proof and its limits.

## Agency store (Supabase)

`schema/agency/agency-documents.sql` creates the one table the agency store
needs (people, roles, workspaces, invitations and settings) and the public
`workspace-logos` storage bucket for workspace logos. Run it in the
agency's own Supabase project, never a client site's database, then set
`AGENCY_SUPABASE_URL` and `AGENCY_SUPABASE_SERVICE_ROLE_KEY`. See
`docs/cms/client-workspaces.md` for the first-start import.
