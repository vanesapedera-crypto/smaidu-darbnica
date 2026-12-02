-- Algu nosūtīšana meitenēm: kamēr mēnesim nav ieraksta, sadaļā "Mana alga" summas nav redzamas.
-- Ierakstu izveido poga "Sūtīt algas" sadaļā "Algas" (Kristīne / Vanesa). Palaist var atkārtoti.
create table if not exists public.payroll_releases (
  month text primary key,               -- 'YYYY-MM'
  released_at timestamptz not null default now(),
  released_by text
);
alter table public.payroll_releases enable row level security;
drop policy if exists "payroll_releases_manager" on public.payroll_releases;
create policy "payroll_releases_manager" on public.payroll_releases for all using (public.is_manager()) with check (public.is_manager());
