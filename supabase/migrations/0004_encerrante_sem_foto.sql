-- Encerrantes passam a ser digitados sem foto de cada bico.
-- Rodar uma vez no SQL Editor do Supabase.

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
