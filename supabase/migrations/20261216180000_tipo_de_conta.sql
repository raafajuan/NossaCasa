-- Separa conta corrente (dia a dia) do dinheiro guardado. Pode rodar mais de uma vez.
alter table public.contas add column if not exists tipo text not null default 'guardado';
alter table public.contas drop constraint if exists contas_tipo_check;
alter table public.contas add constraint contas_tipo_check check (tipo in ('guardado', 'corrente'));
notify pgrst, 'reload schema';
