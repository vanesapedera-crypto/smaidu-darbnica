-- Algu izmaksas pa mēnešiem: cik izmaksāts; atlikums pāriet uz nākamo mēnesi
create table if not exists public.payroll_payments (
  month text not null,              -- 'YYYY-MM'
  person text not null,             -- vārds, kā algās
  paid numeric(10,2) not null default 0,
  carry_in numeric(10,2) not null default 0,  -- neizmaksātais no iepriekšējiem mēnešiem
  balance numeric(10,2) not null default 0,   -- atlikums, kas pāriet uz nākamo mēnesi
  updated_at timestamptz not null default now(),
  primary key (month, person)
);
alter table public.payroll_payments enable row level security;
drop policy if exists "payroll_payments_manager" on public.payroll_payments;
create policy "payroll_payments_manager" on public.payroll_payments for all using (public.is_manager()) with check (public.is_manager());
