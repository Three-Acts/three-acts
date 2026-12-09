-- Agency store: people, roles, workspaces, invitations, settings and
-- workspace logos. Run once in the agency's own Supabase project (not a
-- client site's database), then set AGENCY_SUPABASE_URL and
-- AGENCY_SUPABASE_SERVICE_ROLE_KEY.
--
-- One row holds the whole agency document. Every write is a compare-and-swap
-- on `version` (update ... where version = <read version>), so concurrent
-- changes can't overwrite each other.

create table if not exists public.agency_documents (
  id text primary key,
  version bigint not null check (version > 0),
  document jsonb not null,
  updated_at timestamptz not null default now()
);

-- Only the API's service role reads or writes this table.
alter table public.agency_documents enable row level security;
revoke all on table public.agency_documents from anon, authenticated;

-- Workspace logos. Public, so the CMS shows them by URL without signing.
-- No storage policies: only the API's service role (which bypasses row level
-- security) uploads, after checking each file is a square PNG or SVG of at
-- least 128 px with no scripts. Each upload gets a new name and old files stay,
-- so a logo never changes under its URL.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('workspace-logos', 'workspace-logos', true, 1048576, array['image/png', 'image/svg+xml'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
