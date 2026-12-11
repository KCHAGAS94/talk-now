-- MyEnglishLoop: "Conversa com amigos".
-- Run once in Supabase → SQL Editor → New query → paste → Run.

create table if not exists public.messages (
  id bigint generated always as identity primary key,
  from_code text not null check (char_length(from_code) between 4 and 12),
  to_code text not null check (char_length(to_code) between 4 and 12),
  from_name text not null default '' check (char_length(from_name) <= 40),
  en text not null default '' check (char_length(en) <= 1000),
  pt text not null default '' check (char_length(pt) <= 1000),
  created_at timestamptz not null default now()
);

create index if not exists messages_to_from on public.messages (to_code, from_code, id);
create index if not exists messages_from_to on public.messages (from_code, to_code, id);

-- The app has no login: it may read and send messages, never edit or delete them.
alter table public.messages enable row level security;

drop policy if exists "app reads messages" on public.messages;
create policy "app reads messages" on public.messages for select to anon using (true);

drop policy if exists "app sends messages" on public.messages;
create policy "app sends messages" on public.messages for insert to anon with check (true);

-- New messages are pushed to the app in real time.
alter publication supabase_realtime add table public.messages;
