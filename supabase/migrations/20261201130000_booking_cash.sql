-- Klienta nauda, kas pēc pasākuma palika pie animatores (var būt sadalīta uz vairākām) — atskaita no izmaksas
create table if not exists public.booking_cash (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  person text not null,
  amount numeric(10,2) not null,
  created_at timestamptz not null default now()
);
create index if not exists booking_cash_booking_idx on public.booking_cash (booking_id);
alter table public.booking_cash enable row level security;
drop policy if exists "booking_cash_manager" on public.booking_cash;
create policy "booking_cash_manager" on public.booking_cash for all using (public.is_manager()) with check (public.is_manager());
