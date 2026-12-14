-- Dados iniciais do Auto Posto Sigma (pode editar tudo depois na tela de Cadastros)

insert into public.configuracoes (id) values (1) on conflict do nothing;

insert into public.combustiveis (nome, sigla, ordem) values
  ('Gasolina comum', 'G', 1),
  ('Etanol comum', 'A', 2),
  ('Diesel S500', 'D', 3)
on conflict (sigla) do nothing;

insert into public.tanques (nome, combustivel_id, ordem)
select 'Tanque ' || c.nome, c.id, c.ordem from public.combustiveis c
where not exists (select 1 from public.tanques t where t.combustivel_id = c.id);

insert into public.bicos (codigo, combustivel_id, tanque_id, ordem)
select b.codigo, c.id, t.id, b.ordem
from (values ('B1','G',1), ('B2','A',2), ('B3','A',3), ('B4','G',4), ('B7','D',7)) as b(codigo, sigla, ordem)
join public.combustiveis c on c.sigla = b.sigla
join public.tanques t on t.combustivel_id = c.id
on conflict (codigo) do nothing;

insert into public.maquininhas (nome, operadora, formas, ordem)
select * from (values
  ('Sicoob', 'Sicoob', array['credito','debito','pix'], 1),
  ('InfinitePay', 'InfinitePay', array['credito','debito','pix'], 2),
  ('Cielo', 'Cielo', array['credito','debito','voucher','pre_pago'], 3)
) as m(nome, operadora, formas, ordem)
where not exists (select 1 from public.maquininhas);
