-- Run this once in Supabase Dashboard > SQL Editor.
-- Every conversation belongs to one authenticated account. RLS prevents cross-user access.

create table if not exists public.conversations (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New conversation',
  model_id text not null,
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint conversations_messages_array check (jsonb_typeof(messages) = 'array')
);

create index if not exists conversations_user_updated_idx
  on public.conversations (user_id, updated_at desc);

alter table public.conversations enable row level security;

drop policy if exists "Users can read their own conversations" on public.conversations;
create policy "Users can read their own conversations"
  on public.conversations for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own conversations" on public.conversations;
create policy "Users can create their own conversations"
  on public.conversations for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own conversations" on public.conversations;
create policy "Users can update their own conversations"
  on public.conversations for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own conversations" on public.conversations;
create policy "Users can delete their own conversations"
  on public.conversations for delete
  to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.conversations to authenticated;

-- Users' provider API keys are encrypted by the server before storage.
-- No anon/authenticated policies are created for this table; browser clients cannot read ciphertext.
-- Server routes validate the user's Supabase session, then use the server-only service role key
-- and explicitly filter every query by the verified auth.users.id.

create table if not exists public.provider_credentials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('openai','xai','gemini','glm','christy','anthropic')),
  encrypted_api_key text not null,
  base_url text,
  model_override text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider)
);

create index if not exists provider_credentials_user_idx
  on public.provider_credentials (user_id);

alter table public.provider_credentials enable row level security;
revoke all on public.provider_credentials from anon, authenticated;
grant all on public.provider_credentials to service_role;

-- Intentionally no client-facing policies for provider_credentials.
-- Server endpoints use a validated user session and the server-only service role key.
