-- Regras de acesso por papel, garantidas no banco (Row Level Security)

create or replace function public.eh_dono() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfis where id = auth.uid() and papel = 'dono' and ativo);
$$;

create or replace function public.eh_ativo() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfis where id = auth.uid() and ativo);
$$;

-- Pode alterar os detalhes deste fechamento? Dono sempre; funcionária só o dela, em rascunho ou reaberto.
create or replace function public.pode_editar(fid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select eh_dono() or exists (
    select 1 from fechamentos f
    where f.id = fid and f.funcionaria_id = auth.uid()
      and f.status in ('rascunho', 'reaberto') and eh_ativo()
  );
$$;

create or replace function public.pode_ver(fid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select eh_dono() or exists (
    select 1 from fechamentos f where f.id = fid and f.funcionaria_id = auth.uid() and eh_ativo()
  );
$$;

-- ============ Liga o RLS em tudo ============
do $$
declare t text;
begin
  foreach t in array array[
    'perfis','combustiveis','tanques','bicos','maquininhas','feriados','configuracoes','clientes_prazo',
    'fechamentos','leituras_encerrante','relatorios_venda','vendas_combustivel','itens_conveniencia',
    'cupons_caixa','relatorios_maquininha','leituras_maquininha','contagens_caixa','pix_direto',
    'saidas_caixa','recebimentos_prazo','medicoes_tanque','historico_alteracoes'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Perfis: cada um vê o seu; o dono vê e altera todos
create policy perfis_ver on public.perfis for select using (id = auth.uid() or eh_dono());
create policy perfis_dono on public.perfis for all using (eh_dono()) with check (eh_dono());

-- Cadastros: qualquer usuário ativo lê; só o dono altera
do $$
declare t text;
begin
  foreach t in array array['combustiveis','tanques','bicos','maquininhas','feriados','configuracoes','clientes_prazo'] loop
    execute format('create policy %I on public.%I for select using (eh_ativo())', t || '_ler', t);
    execute format('create policy %I on public.%I for all using (eh_dono()) with check (eh_dono())', t || '_dono', t);
  end loop;
end $$;

-- Fechamentos
create policy fech_ver on public.fechamentos for select
  using (eh_dono() or (funcionaria_id = auth.uid() and eh_ativo()));
create policy fech_criar on public.fechamentos for insert
  with check (eh_dono() or (funcionaria_id = auth.uid() and status = 'rascunho' and eh_ativo()));
-- A funcionária altera o seu enquanto está em rascunho/reaberto e não consegue mudar o status para enviado/aprovado
-- (o envio passa pela função enviar_fechamento, que valida tudo).
create policy fech_alterar on public.fechamentos for update
  using (eh_dono() or (funcionaria_id = auth.uid() and status in ('rascunho','reaberto') and eh_ativo()))
  with check (eh_dono() or (funcionaria_id = auth.uid() and status in ('rascunho','reaberto')));
create policy fech_apagar on public.fechamentos for delete
  using (eh_dono() or (funcionaria_id = auth.uid() and status = 'rascunho'));

-- Detalhes do fechamento
do $$
declare t text;
begin
  foreach t in array array[
    'leituras_encerrante','relatorios_venda','vendas_combustivel','itens_conveniencia','cupons_caixa',
    'relatorios_maquininha','leituras_maquininha','contagens_caixa','pix_direto','saidas_caixa','recebimentos_prazo'
  ] loop
    execute format('create policy %I on public.%I for select using (pode_ver(fechamento_id))', t || '_ver', t);
    execute format('create policy %I on public.%I for insert with check (pode_editar(fechamento_id))', t || '_criar', t);
    execute format('create policy %I on public.%I for update using (pode_editar(fechamento_id)) with check (pode_editar(fechamento_id))', t || '_alterar', t);
    execute format('create policy %I on public.%I for delete using (pode_editar(fechamento_id))', t || '_apagar', t);
  end loop;
end $$;

-- Medição dos tanques: qualquer funcionária lança; corrige só a sua no mesmo dia; dono faz tudo
create policy med_ver on public.medicoes_tanque for select using (eh_ativo());
create policy med_criar on public.medicoes_tanque for insert
  with check (eh_dono() or (eh_ativo() and medido_por = auth.uid()));
create policy med_alterar on public.medicoes_tanque for update
  using (eh_dono() or (medido_por = auth.uid() and data >= current_date - 1))
  with check (eh_dono() or (medido_por = auth.uid()));
create policy med_apagar on public.medicoes_tanque for delete using (eh_dono());

-- Histórico: só o dono lê; ninguém grava direto (só o gatilho)
create policy hist_ver on public.historico_alteracoes for select using (eh_dono());

-- ============ Fotos (Supabase Storage) ============
-- Caminho das fotos: <fechamento_id>/<arquivo>  ou  medicoes/<data>/<arquivo>
insert into storage.buckets (id, name, public) values ('fotos', 'fotos', false)
  on conflict (id) do nothing;

create or replace function public.pode_enviar_foto(caminho text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare pasta text := split_part(caminho, '/', 1);
begin
  if pasta = 'medicoes' then return eh_ativo(); end if;
  begin
    return pode_editar(pasta::uuid);
  exception when invalid_text_representation then
    return false;
  end;
end $$;

create or replace function public.pode_ver_foto(caminho text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare pasta text := split_part(caminho, '/', 1);
begin
  if eh_dono() then return true; end if;
  if pasta = 'medicoes' then return eh_ativo(); end if;
  begin
    return pode_ver(pasta::uuid);
  exception when invalid_text_representation then
    return false;
  end;
end $$;

create policy fotos_ver on storage.objects for select
  using (bucket_id = 'fotos' and pode_ver_foto(name));
create policy fotos_enviar on storage.objects for insert
  with check (bucket_id = 'fotos' and pode_enviar_foto(name));
create policy fotos_apagar on storage.objects for delete
  using (bucket_id = 'fotos' and (eh_dono() or pode_enviar_foto(name)));
