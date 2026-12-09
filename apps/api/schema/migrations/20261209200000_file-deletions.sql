-- Stored files waiting to be deleted. Deleting an asset removes it from the
-- library at once; its file stays until a publish made after the delete is
-- live, then the API deletes it and drops the row (collectDeletedFiles in
-- api/_lib/cms/service.ts). Written only by the API's service role.
begin;

create table if not exists public.cms_file_deletions (
  url text primary key check (url <> ''),
  requested_at timestamptz not null default now()
);

create index if not exists cms_file_deletions_requested_at_idx on public.cms_file_deletions (requested_at);

alter table public.cms_file_deletions enable row level security;
revoke all on public.cms_file_deletions from public;

commit;
