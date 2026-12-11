-- MyEnglishLoop: "Conversa com amigos".
-- Run once in Supabase → SQL Editor → New query → paste → Run.

create table if not exists public.messages (
  id bigint generated always as identity primary key,
  from_code text not null check (char_length(from_code) between 4 and 12),
  to_code text not null check (char_length(to_code) between 4 and 12),
  from_name text not null default '' check (char_length(from_name) <= 40),
  en text not null default '' check (char_length(en) <= 1000),
  pt text not null default '' check (char_length(pt) <= 1000),
  phonetic text not null default '' check (char_length(phonetic) <= 1000),
  audio_url text not null default '' check (char_length(audio_url) <= 500),
  created_at timestamptz not null default now()
);

create index if not exists messages_to_from on public.messages (to_code, from_code, id);
create index if not exists messages_from_to on public.messages (from_code, to_code, id);

-- The app has no login: it may read and send messages, never edit or delete them.
-- (Explicit grant: works even if "Grant API access to new tables automatically" was turned off.)
grant select, insert on public.messages to anon;
alter table public.messages enable row level security;

drop policy if exists "app reads messages" on public.messages;
create policy "app reads messages" on public.messages for select to anon using (true);

drop policy if exists "app sends messages" on public.messages;
create policy "app sends messages" on public.messages for insert to anon with check (true);

-- New messages are pushed to the app in real time.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;

-- v2: voice messages with pronunciation.
alter table public.messages add column if not exists phonetic text not null default '' check (char_length(phonetic) <= 1000);
alter table public.messages add column if not exists audio_url text not null default '' check (char_length(audio_url) <= 500);

-- Public bucket for the voice recordings (max 2 MB each, WAV only).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('voices', 'voices', true, 2097152, array['audio/wav', 'audio/x-wav'])
on conflict (id) do nothing;

-- The app may upload new recordings; it can't list, replace or delete them.
drop policy if exists "app uploads voices" on storage.objects;
create policy "app uploads voices" on storage.objects for insert to anon with check (bucket_id = 'voices');
