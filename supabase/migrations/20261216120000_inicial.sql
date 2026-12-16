-- Nossa Casa: tabelas e regras de acesso.
-- Pode ser executado mais de uma vez sem apagar nada.

create table if not exists public.categorias (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique check (length(trim(nome)) between 1 and 60),
  criado_em timestamptz not null default now()
);
create table if not exists public.subcategorias (
  id uuid primary key default gen_random_uuid(),
  categoria_id uuid not null references public.categorias(id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 60),
  criado_em timestamptz not null default now(),
  unique (categoria_id, nome)
);
create table if not exists public.cartoes (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique check (length(trim(nome)) between 1 and 60),
  fecha int not null check (fecha between 1 and 31),
  vence int not null check (vence between 1 and 31),
  cor text not null default '#1D3F94' check (cor ~ '^#[0-9A-Fa-f]{6}$'),
  criado_em timestamptz not null default now()
);
create table if not exists public.contas (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique check (length(trim(nome)) between 1 and 60),
  dono text not null check (dono in ('Rafael', 'Thayná', 'Casal')),
  rende text not null default '' check (length(rende) <= 60),
  criado_em timestamptz not null default now()
);
create table if not exists public.gastos (
  id uuid primary key default gen_random_uuid(),
  pessoa text not null check (pessoa in ('Rafael', 'Thayná')),
  descricao text not null check (length(trim(descricao)) between 1 and 120),
  valor numeric(12,2) not null check (valor > 0),
  forma text not null check (forma in ('cartao', 'pix', 'debito', 'dinheiro', 'vale')),
  cartao_id uuid references public.cartoes(id) on delete restrict,
  parcelas int not null default 1 check (parcelas between 1 and 48),
  primeira_fatura date,
  categoria_id uuid references public.categorias(id) on delete restrict,
  subcategoria_id uuid references public.subcategorias(id) on delete set null,
  data date not null,
  criado_em timestamptz not null default now(),
  check ((forma = 'cartao') = (cartao_id is not null)),
  check ((forma = 'cartao') = (primeira_fatura is not null)),
  check (forma = 'cartao' or parcelas = 1)
);
create table if not exists public.entradas (
  id uuid primary key default gen_random_uuid(),
  pessoa text not null check (pessoa in ('Rafael', 'Thayná')),
  tipo text not null check (tipo in ('Salário', 'Adiantamento', 'Vale-presente', 'Outro')),
  descricao text not null default '' check (length(descricao) <= 120),
  valor numeric(12,2) not null check (valor > 0),
  data date not null,
  criado_em timestamptz not null default now()
);
create table if not exists public.movimentos (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references public.contas(id) on delete cascade,
  pessoa text not null check (pessoa in ('Rafael', 'Thayná')),
  tipo text not null check (tipo in ('guardei', 'retirei', 'saldo')),
  valor numeric(12,2) not null check (valor >= 0),
  data date not null,
  criado_em timestamptz not null default now()
);
create index if not exists gastos_data on public.gastos (data);
create index if not exists movimentos_conta on public.movimentos (conta_id, data);

-- Somente o usuário da casa, já autenticado, lê e grava. Visitante não vê nada.
do $$
declare t text;
begin
  foreach t in array array['categorias','subcategorias','cartoes','contas','gastos','entradas','movimentos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists casa on public.%I', t);
    execute format($p$create policy casa on public.%I for all to authenticated
      using ((select auth.jwt() ->> 'email') = 'nossacasa@nossacasa.test')
      with check ((select auth.jwt() ->> 'email') = 'nossacasa@nossacasa.test')$p$, t);
  end loop;
end $$;

-- Categorias iniciais, só se ainda não existir nenhuma.
do $$
declare r record; novo uuid;
begin
  if exists (select 1 from public.categorias) then return; end if;
  for r in select * from (values
    ('Alimentação', array['Mercado','Padaria','Restaurante','Delivery']),
    ('Moradia', array['Aluguel','Condomínio','Luz','Água','Internet']),
    ('Transporte', array['Combustível','Estacionamento','Manutenção','Aplicativo']),
    ('Casa', array['Eletrodomésticos','Móveis','Manutenção']),
    ('Saúde', array['Farmácia','Consultas','Plano de saúde']),
    ('Lazer', array['Passeios','Streaming','Presentes']),
    ('Vestuário', array['Roupas','Calçados']),
    ('Outros', array['Diversos'])
  ) as v(nome, subs) loop
    insert into public.categorias (nome) values (r.nome) returning id into novo;
    insert into public.subcategorias (categoria_id, nome) select novo, unnest(r.subs);
  end loop;
end $$;
