-- Funções usadas pelo app

-- Última leitura de cada bico antes de (data, turno), vinda de fechamentos já enviados.
-- A funcionária não lê os fechamentos das outras, mas precisa ver a leitura anterior: por isso security definer.
create or replace function public.ultimas_leituras(p_data date, p_turno int)
returns table (bico_id uuid, leitura numeric, data date, turno int)
language sql stable security definer set search_path = public as $$
  select distinct on (l.bico_id) l.bico_id, l.leitura_final, f.data, f.turno
  from leituras_encerrante l
  join fechamentos f on f.id = l.fechamento_id
  where eh_ativo()
    and f.status <> 'rascunho'
    and l.leitura_final is not null
    and (f.data, f.turno) < (p_data, p_turno)
  order by l.bico_id, f.data desc, f.turno desc;
$$;

-- Litros já lançados pelos turnos anteriores do mesmo dia (para descontar relatórios do "dia inteiro").
-- Devolve só litros, nunca valores em reais.
create or replace function public.litros_lancados_antes(p_data date, p_turno int)
returns table (sistema text, combustivel_id uuid, litros numeric)
language sql stable security definer set search_path = public as $$
  select v.sistema, v.combustivel_id, sum(v.litros)
  from vendas_combustivel v
  join fechamentos f on f.id = v.fechamento_id
  where eh_ativo() and f.data = p_data and f.turno < p_turno and f.status <> 'rascunho'
  group by v.sistema, v.combustivel_id;
$$;

-- Envio: valida tudo no servidor, grava a leitura anterior e trava o fechamento.
create or replace function public.enviar_fechamento(p_id uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  f fechamentos;
  erros text[] := '{}';
  r record;
  s text;
begin
  select * into f from fechamentos where id = p_id;
  if not found then return jsonb_build_object('ok', false, 'erros', array['Fechamento não encontrado']); end if;
  if not pode_editar(p_id) then
    return jsonb_build_object('ok', false, 'erros', array['Este fechamento já foi enviado e está travado']);
  end if;

  -- Encerrantes
  for r in
    select b.id, b.codigo, l.leitura_final, l.foto_path, u.leitura as anterior
    from bicos b
    left join leituras_encerrante l on l.bico_id = b.id and l.fechamento_id = p_id
    left join ultimas_leituras(f.data, f.turno) u on u.bico_id = b.id
    where b.ativo order by b.ordem
  loop
    if r.leitura_final is null then erros := erros || format('Encerrante %s: falta a leitura', r.codigo); end if;
    if r.foto_path is null then erros := erros || format('Encerrante %s: falta a foto', r.codigo); end if;
    if r.leitura_final is not null and r.anterior is not null and r.leitura_final < r.anterior then
      erros := erros || format('Encerrante %s: leitura menor que a anterior (%s)', r.codigo, r.anterior);
    end if;
  end loop;

  foreach s in array array['posto', 'conveniencia'] loop
    if not exists (select 1 from relatorios_venda where fechamento_id = p_id and sistema = s and total_geral is not null) then
      erros := erros || format('Relatório de vendas (%s): falta o total geral', s);
    end if;
    if not exists (select 1 from relatorios_venda where fechamento_id = p_id and sistema = s and foto_path is not null) then
      erros := erros || format('Relatório de vendas (%s): falta o print', s);
    end if;
    if not exists (select 1 from cupons_caixa where fechamento_id = p_id and sistema = s
                   and troco_inicial is not null and fechamento is not null and total_vendas is not null) then
      erros := erros || format('Cupom do caixa (%s): faltam valores', s);
    end if;
    if not exists (select 1 from cupons_caixa where fechamento_id = p_id and sistema = s and foto_path is not null) then
      erros := erros || format('Cupom do caixa (%s): falta a foto', s);
    end if;
    if not exists (select 1 from contagens_caixa where fechamento_id = p_id and sistema = s
                   and dinheiro_contado is not null and envelope_cofre is not null and troco_deixado is not null) then
      erros := erros || format('Dinheiro (%s): falta a contagem', s);
    end if;
  end loop;

  for r in
    select m.nome, rm.foto_path, rm.periodo_de, rm.periodo_ate
    from maquininhas m
    left join relatorios_maquininha rm on rm.maquininha_id = m.id and rm.fechamento_id = p_id
    where m.ativa order by m.ordem
  loop
    if r.foto_path is null then erros := erros || format('Maquininha %s: falta a foto', r.nome); end if;
    if r.periodo_de is null or r.periodo_ate is null then
      erros := erros || format('Maquininha %s: falta o período impresso', r.nome);
    end if;
  end loop;

  -- Medição dos tanques: obrigatória antes do 1º turno do dia
  if f.turno = 1 then
    for r in
      select t.nome from tanques t
      where t.ativo and not exists (select 1 from medicoes_tanque m where m.tanque_id = t.id and m.data = f.data)
      order by t.ordem
    loop
      erros := erros || format('Medição dos tanques: falta a de hoje (%s)', r.nome);
    end loop;
  end if;

  if array_length(erros, 1) > 0 then
    return jsonb_build_object('ok', false, 'erros', erros);
  end if;

  update leituras_encerrante l set leitura_anterior = u.leitura
  from ultimas_leituras(f.data, f.turno) u
  where l.fechamento_id = p_id and l.bico_id = u.bico_id;

  update fechamentos set status = 'enviado', enviado_em = now(), atualizado_em = now() where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- Atualiza "atualizado_em"
create or replace function public.tocar_atualizado() returns trigger language plpgsql as $$
begin new.atualizado_em := now(); return new; end $$;
create trigger fechamentos_tocar before update on public.fechamentos
  for each row execute function public.tocar_atualizado();

-- Histórico: registra toda alteração feita pelo dono e toda mudança de status
create or replace function public.registrar_alteracao() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  antes jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  depois jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  fid uuid;
  st text;
begin
  if tg_table_name = 'fechamentos' then
    fid := coalesce(depois->>'id', antes->>'id')::uuid;
  else
    fid := coalesce(depois->>'fechamento_id', antes->>'fechamento_id')::uuid;
  end if;
  select status into st from fechamentos where id = fid;

  if eh_dono() and (st is null or st <> 'rascunho' or tg_table_name = 'fechamentos')
     or (tg_table_name = 'fechamentos' and antes->>'status' is distinct from depois->>'status') then
    if antes is distinct from depois then
      insert into historico_alteracoes (tabela, registro_id, fechamento_id, operacao, alterado_por, antes, depois)
      values (tg_table_name, coalesce(depois->>'id', antes->>'id')::uuid, fid, tg_op, auth.uid(), antes, depois);
    end if;
  end if;
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'fechamentos','leituras_encerrante','relatorios_venda','vendas_combustivel','cupons_caixa',
    'relatorios_maquininha','leituras_maquininha','contagens_caixa','pix_direto','saidas_caixa','recebimentos_prazo'
  ] loop
    execute format('create trigger %I after update or delete on public.%I for each row execute function public.registrar_alteracao()', t || '_hist', t);
  end loop;
end $$;

grant execute on function public.ultimas_leituras, public.litros_lancados_antes, public.enviar_fechamento to authenticated;
