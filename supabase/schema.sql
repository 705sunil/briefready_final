-- Idempotent non-destructive SQL schema & RLS migration for BriefReady.
-- Run this entire script in the Supabase Dashboard -> SQL Editor.

-- 1. Projects table scoped strictly to authenticated Supabase users
create table if not exists public.briefready_projects (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  status text not null default 'Draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  payload jsonb not null
);

-- Safe column & default migration if table existed previously
alter table public.briefready_projects
  add column if not exists user_id uuid references auth.users(id) on delete cascade;

alter table public.briefready_projects
  alter column user_id set default auth.uid();

alter table public.briefready_projects enable row level security;

create index if not exists briefready_projects_updated_idx
  on public.briefready_projects (updated_at desc);

create index if not exists briefready_projects_user_updated_idx
  on public.briefready_projects (user_id, updated_at desc);

-- Strict per-user RLS policies (anonymous public access is denied)
drop policy if exists "briefready_projects_select_own" on public.briefready_projects;
create policy "briefready_projects_select_own"
  on public.briefready_projects
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "briefready_projects_insert_own" on public.briefready_projects;
create policy "briefready_projects_insert_own"
  on public.briefready_projects
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "briefready_projects_update_own" on public.briefready_projects;
create policy "briefready_projects_update_own"
  on public.briefready_projects
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "briefready_projects_delete_own" on public.briefready_projects;
create policy "briefready_projects_delete_own"
  on public.briefready_projects
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- 2. Secure client review share links (ONLY SHA-256 token hashes are stored, never plaintext tokens)
create table if not exists public.briefready_share_links (
  id text primary key,
  project_id text not null,
  owner_user_id uuid references auth.users(id) on delete set null,
  project_name text not null,
  version_id text not null,
  scope_digest text not null,
  token_hash text not null unique,
  owner_token_hash text not null,
  status text not null default 'Shared',
  expires_at timestamptz not null,
  revoked_at timestamptz,
  approved_at timestamptz,
  approved_by text,
  approved_version_id text,
  approved_scope_digest text,
  snapshot jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.briefready_share_links
  add column if not exists owner_user_id uuid references auth.users(id) on delete set null;

alter table public.briefready_share_links enable row level security;

create index if not exists briefready_share_links_token_hash_idx
  on public.briefready_share_links (token_hash);

create index if not exists briefready_share_links_owner_idx
  on public.briefready_share_links (owner_user_id);

drop policy if exists "briefready_share_links_owner_select" on public.briefready_share_links;
create policy "briefready_share_links_owner_select"
  on public.briefready_share_links
  for select
  to authenticated
  using (auth.uid() = owner_user_id);

-- 3. Client review submissions: clarification answers, change requests, and explicit approvals
create table if not exists public.briefready_client_submissions (
  id text primary key,
  share_id text not null references public.briefready_share_links(id) on delete cascade,
  version_id text not null,
  scope_digest text not null,
  kind text not null,
  client_name text not null,
  client_email text,
  comment text not null default '',
  clarification_answers jsonb not null default '[]'::jsonb,
  suggested_changes jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.briefready_client_submissions enable row level security;

create index if not exists briefready_client_submissions_share_idx
  on public.briefready_client_submissions (share_id, created_at desc);

drop policy if exists "briefready_client_submissions_owner_select" on public.briefready_client_submissions;
create policy "briefready_client_submissions_owner_select"
  on public.briefready_client_submissions
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.briefready_share_links sl
      where sl.id = share_id
        and sl.owner_user_id = auth.uid()
    )
  );
