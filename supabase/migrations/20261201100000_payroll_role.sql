-- Loma pasākumā algām: null — animatore, 'paligs', 'spa-paligs' (katrai sava standarta alga pay_rates)
alter table public.payroll add column if not exists role text;
