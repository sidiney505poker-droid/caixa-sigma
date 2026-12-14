-- Auto Posto Sigma — tabelas da etapa 1
-- Rodar no SQL Editor do Supabase na ordem: 0001, 0002, 0003, depois seed.sql

create extension if not exists pgcrypto;

-- ============ Usuários ============
create table public.perfis (
  id uuid primary key references auth.users on delete cascade,
  nome text not null,
  login text not null unique,
  papel text not null check (papel in ('funcionaria', 'dono')),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

-- ============ Cadastros ============
create table public.combustiveis (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  sigla text not null unique,          -- G, A, D
  ordem int not null default 0,
  ativo boolean not null default true
);

create table public.tanques (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  combustivel_id uuid not null references public.combustiveis,
  capacidade_litros numeric(10,0),
  tabela_regua jsonb,                  -- [{ "cm": 10, "litros": 120 }, ...] (opcional)
  ordem int not null default 0,
  ativo boolean not null default true
);

create table public.bicos (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,         -- B1, B2...
  combustivel_id uuid not null references public.combustiveis,
  tanque_id uuid references public.tanques,
  ordem int not null default 0,
  ativo boolean not null default true
);

create table public.maquininhas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  operadora text not null,
  formas text[] not null,              -- credito, debito, pix, voucher, pre_pago
  ordem int not null default 0,
  ativa boolean not null default true
);

create table public.feriados (
  data date primary key,
  descricao text,
  turnos int not null default 1 check (turnos in (1, 2))
);

create table public.configuracoes (
  id int primary key default 1 check (id = 1),
  tolerancia_litros numeric(10,3) not null default 2,
  tolerancia_estoque_litros numeric(10,3) not null default 150,
  tolerancia_reais numeric(10,2) not null default 1,
  horario_troca_feriado time not null default '13:30'
);

create table public.clientes_prazo (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  telefone text,
  ativo boolean not null default true
);

-- ============ Fechamento ============
create table public.fechamentos (
  id uuid primary key default gen_random_uuid(),
  data date not null,
  turno int not null check (turno in (1, 2)),
  funcionaria_id uuid not null references public.perfis,
  observacao text,
  status text not null default 'rascunho'
    check (status in ('rascunho', 'enviado', 'aprovado', 'reaberto')),
  confirmou_leituras boolean not null default false, -- funcionária confirmou leituras fora da tolerância
  enviado_em timestamptz,
  aprovado_em timestamptz,
  aprovado_por uuid references public.perfis,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (data, turno)
);

create table public.leituras_encerrante (
  id uuid primary key default gen_random_uuid(),
  fechamento_id uuid not null references public.fechamentos on delete cascade,
  bico_id uuid not null references public.bicos,
  leitura_final numeric(14,3) check (leitura_final >= 0),
  leitura_anterior numeric(14,3),      -- gravada no envio
  afericao_litros numeric(10,3) not null default 0 check (afericao_litros >= 0),
  foto_path text,
  unique (fechamento_id, bico_id)
);

-- "Relatório de Vendas por Produtos" de cada sistema
create table public.relatorios_venda (
  id uuid primary key default gen_random_uuid(),
  fechamento_id uuid not null references public.fechamentos on delete cascade,
  sistema text not null check (sistema in ('posto', 'conveniencia')),
  abrangencia text not null default 'turno' check (abrangencia in ('turno', 'dia')),
  total_geral numeric(12,2) check (total_geral >= 0),
  foto_path text,
  unique (fechamento_id, sistema)
);

create table public.vendas_combustivel (
  id uuid primary key default gen_random_uuid(),
  fechamento_id uuid not null references public.fechamentos on delete cascade,
  sistema text not null check (sistema in ('posto', 'conveniencia')),
  combustivel_id uuid not null references public.combustiveis,
  litros numeric(12,3) not null default 0 check (litros >= 0),
  valor numeric(12,2) not null default 0 check (valor >= 0),
  unique (fechamento_id, sistema, combustivel_id)
);

create table public.itens_conveniencia (   -- preenchida pela importação do XLS (etapa 4)
  id uuid primary key default gen_random_uuid(),
  fechamento_id uuid not null references public.fechamentos on delete cascade,
  codigo text,
  produto text not null,
  quantidade numeric(12,3) not null,
  preco_unitario numeric(12,2),
  total numeric(12,2) not null
);

create table public.cupons_caixa (
  id uuid primary key default gen_random_uuid(),
  fechamento_id uuid not null references public.fechamentos on delete cascade,
  sistema text not null check (sistema in ('posto', 'conveniencia')),
  troco_inicial numeric(12,2) check (troco_inicial >= 0),
  entrada_dinheiro numeric(12,2) check (entrada_dinheiro >= 0),
  entrada_cheque numeric(12,2) check (entrada_cheque >= 0),
  saida_dinheiro numeric(12,2) check (saida_dinheiro >= 0),
  saida_cheque numeric(12,2) check (saida_cheque >= 0),
  fechamento numeric(12,2) check (fechamento >= 0),
  trans_cofre numeric(12,2) check (trans_cofre >= 0),
  troco_proximo numeric(12,2) check (troco_proximo >= 0),
  vendas_titulo numeric(12,2) check (vendas_titulo >= 0),
  titulo_manual numeric(12,2) check (titulo_manual >= 0),
  cartao_credito numeric(12,2) check (cartao_credito >= 0),
  cartao_debito numeric(12,2) check (cartao_debito >= 0),
  vale_alimentacao numeric(12,2) check (vale_alimentacao >= 0),
  a_vista numeric(12,2) check (a_vista >= 0),
  deposito_pix numeric(12,2) check (deposito_pix >= 0),
  total_vendas numeric(12,2) check (total_vendas >= 0),
  total_recebimentos numeric(12,2) check (total_recebimentos >= 0),
  foto_path text,
  unique (fechamento_id, sistema)
);

create table public.relatorios_maquininha (
  id uuid primary key default gen_random_uuid(),
  fechamento_id uuid not null references public.fechamentos on delete cascade,
  maquininha_id uuid not null references public.maquininhas,
  periodo_de timestamp,
  periodo_ate timestamp,
  foto_path text,
  unique (fechamento_id, maquininha_id)
);

create table public.leituras_maquininha (
  id uuid primary key default gen_random_uuid(),
  fechamento_id uuid not null references public.fechamentos on delete cascade,
  maquininha_id uuid not null references public.maquininhas,
  forma text not null check (forma in ('credito', 'debito', 'pix', 'voucher', 'pre_pago')),
  valor_impresso numeric(12,2) not null default 0 check (valor_impresso >= 0),
  valor_turno numeric(12,2),            -- calculado nas conferências (etapa 2)
  unique (fechamento_id, maquininha_id, forma)
);

-- Dinheiro contado na gaveta de cada caixa
create table public.contagens_caixa (
  id uuid primary key default gen_random_uuid(),
  fechamento_id uuid not null references public.fechamentos on delete cascade,
  sistema text not null check (sistema in ('posto', 'conveniencia')),
  dinheiro_contado numeric(12,2) check (dinheiro_contado >= 0),
  cheques_contados numeric(12,2) not null default 0 check (cheques_contados >= 0),
  envelope_cofre numeric(12,2) check (envelope_cofre >= 0),
  troco_deixado numeric(12,2) check (troco_deixado >= 0),
  unique (fechamento_id, sistema)
);

create table public.pix_direto (
  id uuid primary key default gen_random_uuid(),
  fechamento_id uuid not null references public.fechamentos on delete cascade,
  valor numeric(12,2) not null check (valor > 0),
  horario time,
  comprovante_path text
);

create table public.saidas_caixa (
  id uuid primary key default gen_random_uuid(),
  fechamento_id uuid not null references public.fechamentos on delete cascade,
  sistema text not null check (sistema in ('posto', 'conveniencia')),
  valor numeric(12,2) not null check (valor > 0),
  motivo text not null,
  comprovante_path text
);

create table public.recebimentos_prazo (
  id uuid primary key default gen_random_uuid(),
  fechamento_id uuid not null references public.fechamentos on delete cascade,
  sistema text not null check (sistema in ('posto', 'conveniencia')),
  cliente_id uuid references public.clientes_prazo,
  cliente_nome text not null,
  valor numeric(12,2) not null check (valor > 0),
  forma text not null check (forma in ('dinheiro', 'cheque', 'pix'))
);

create table public.medicoes_tanque (
  id uuid primary key default gen_random_uuid(),
  data date not null,
  tanque_id uuid not null references public.tanques,
  regua_cm numeric(8,1) check (regua_cm >= 0),
  litros numeric(10,0) check (litros >= 0),
  medido_por uuid not null default auth.uid() references public.perfis,
  foto_path text,
  criado_em timestamptz not null default now(),
  unique (data, tanque_id)
);

create table public.historico_alteracoes (
  id bigserial primary key,
  tabela text not null,
  registro_id uuid,
  fechamento_id uuid,
  operacao text not null,
  alterado_por uuid,
  alterado_em timestamptz not null default now(),
  antes jsonb,
  depois jsonb
);

create index on public.fechamentos (data desc, turno desc);
create index on public.historico_alteracoes (fechamento_id);
