-- Piemaksa par mēnesi konkrētam cilvēkam (ievada administratore / vadība sadaļā "Algas")
create table if not exists public.payroll_bonuses (
  month text not null,            -- 'YYYY-MM'
  person text not null,           -- vārds, kā algās (piem. 'Agija')
  amount numeric(10,2),
  note text,
  updated_at timestamptz not null default now(),
  primary key (month, person)
);
alter table public.payroll_bonuses enable row level security;
drop policy if exists "payroll_bonuses_manager" on public.payroll_bonuses;
create policy "payroll_bonuses_manager" on public.payroll_bonuses for all using (public.is_manager()) with check (public.is_manager());
