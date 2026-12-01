-- Kalendāra piezīmes: jebkurš komandas loceklis var pievienot piezīmi konkrētam datumam (ar vai bez laika).
-- Redz visa komanda; dzēst var autore vai administratore / vadība.
create table if not exists public.calendar_notes (
  id uuid primary key default gen_random_uuid(),
  note_date date not null,
  note_time text,
  text text not null check (char_length(text) between 1 and 1000),
  author_email text not null,
  author_name text,
  created_at timestamptz not null default now()
);
create index if not exists calendar_notes_date_idx on public.calendar_notes (note_date);

alter table public.calendar_notes enable row level security;

drop policy if exists "calendar_notes_select" on public.calendar_notes;
create policy "calendar_notes_select" on public.calendar_notes for select using (public.is_team());

drop policy if exists "calendar_notes_insert" on public.calendar_notes;
create policy "calendar_notes_insert" on public.calendar_notes for insert
  with check (public.is_team() and lower(author_email) = lower(coalesce(auth.jwt() ->> 'email', '')));

drop policy if exists "calendar_notes_delete" on public.calendar_notes;
create policy "calendar_notes_delete" on public.calendar_notes for delete
  using (public.is_manager() or lower(author_email) = lower(coalesce(auth.jwt() ->> 'email', '')));
