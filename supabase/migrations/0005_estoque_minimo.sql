-- Alerta de estoque baixo nos tanques (padrão 1.500 litros). Rodar uma vez no SQL Editor do Supabase.
alter table public.configuracoes add column if not exists estoque_minimo_litros numeric(10,0) not null default 1500;
