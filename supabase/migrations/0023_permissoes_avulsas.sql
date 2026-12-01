-- =====================================================================
-- FROTA PML — migration 0023: permissões avulsas por pessoa (fase 3)
-- =====================================================================
-- O responsável por uma unidade (unidade_responsaveis) pode repassar parte
-- do que ele faz a um colaborador que está ABAIXO dele. Decisões do Ramon:
--
--   • A permissão vale para a unidade do colaborador E as de baixo (caso do
--     estagiário que vira "gestor da frota" do setor). A unidade fica
--     gravada na linha no momento da concessão.
--   • Só o responsável que gere a unidade da pessoa concede/revoga (e o
--     Master). Ninguém concede a si mesmo, ao Master nem a outro responsável.
--   • Se quem concedeu deixa de gerir aquela unidade, a permissão cai
--     (trigger de limpeza + conferência em tempo real em tem_permissao_de).
--   • Se a pessoa muda de unidade/secretaria ou é desativada, as permissões
--     dela caem.
--   • Toda concessão e remoção fica no histórico (permissoes_historico),
--     gravado por trigger: ninguém edita nem apaga.
--   • 'frota_geral' continua só com o Master (Configurações > Acessos).
--
-- Catálogo:
--   veículos  : veiculos_editar, veiculos_compartilhar, veiculos_manutencao,
--               veiculos_excluir
--   pessoas   : pessoas_cadastrar, pessoas_editar, pessoas_desativar
--   reservas  : reservas_por_outro, reservas_editar, reservas_aprovar,
--               reservas_excluir
--   outros    : relatorios, comunicados, portaria, unidades_editar
--
-- Também: profiles.ativo (desativar pessoa bloqueia o login — o bloqueio
-- em si é feito pelo servidor no Auth) e comunicados por secretaria.
--
-- Idempotente. Pré-requisitos: 0019..0022 aplicadas.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Pessoa ativa/desativada
-- ---------------------------------------------------------------------
alter table public.profiles
  add column if not exists ativo boolean not null default true;

-- ---------------------------------------------------------------------
-- 2) Permissões: catálogo e unidade
-- ---------------------------------------------------------------------
alter table public.permissoes_usuario
  add column if not exists secretaria_id text
    references public.secretarias(id) on delete cascade,
  add column if not exists superintendencia_id text
    references public.superintendencias(id) on delete cascade;

alter table public.permissoes_usuario
  drop constraint if exists permissoes_usuario_permissao_check;
alter table public.permissoes_usuario
  add constraint permissoes_usuario_permissao_check
  check (permissao in (
    'frota_geral',
    'veiculos_editar', 'veiculos_compartilhar', 'veiculos_manutencao', 'veiculos_excluir',
    'pessoas_cadastrar', 'pessoas_editar', 'pessoas_desativar',
    'reservas_por_outro', 'reservas_editar', 'reservas_aprovar', 'reservas_excluir',
    'relatorios', 'comunicados', 'portaria', 'unidades_editar'
  ));

-- Autor e unidade são sempre do servidor: quem concede é quem está logado,
-- e a unidade é a da pessoa no momento da concessão.
create or replace function public.trg_permissoes_usuario()
returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null then
    new.concedida_por := public.meu_profile_id();
  end if;
  if new.permissao <> 'frota_geral' then
    select p.secretaria_id, p.superintendencia_id
      into new.secretaria_id, new.superintendencia_id
      from public.profiles p
     where p.id = new.profile_id;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 3) Histórico (só leitura; quem grava é o trigger)
-- ---------------------------------------------------------------------
create table if not exists public.permissoes_historico (
  id                  text primary key default public.novo_id(),
  profile_id          text not null references public.profiles(id) on delete cascade,
  permissao           text not null,
  acao                text not null check (acao in ('concedida', 'revogada')),
  -- manual | concedente_saiu | mudou_unidade | pessoa_desativada | unidade_removida
  motivo              text not null default 'manual',
  feito_por           text references public.profiles(id) on delete set null,
  concedida_por       text references public.profiles(id) on delete set null,
  secretaria_id       text references public.secretarias(id) on delete set null,
  superintendencia_id text references public.superintendencias(id) on delete set null,
  em                  timestamptz not null default now()
);
create index if not exists idx_permissoes_historico_profile
  on public.permissoes_historico (profile_id, em desc);

create or replace function public.trg_permissoes_historico()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_motivo text := coalesce(nullif(current_setting('frota.motivo_permissao', true), ''), 'manual');
  v_autor  text := case when auth.uid() is null then null else public.meu_profile_id() end;
begin
  if tg_op = 'INSERT' then
    insert into public.permissoes_historico
      (profile_id, permissao, acao, motivo, feito_por, concedida_por,
       secretaria_id, superintendencia_id)
    values
      (new.profile_id, new.permissao, 'concedida', 'manual', coalesce(v_autor, new.concedida_por),
       new.concedida_por, new.secretaria_id, new.superintendencia_id);
    return new;
  end if;
  -- DELETE (a pessoa pode estar sendo apagada junto: aí não há o que registrar)
  if exists (select 1 from public.profiles p where p.id = old.profile_id) then
    insert into public.permissoes_historico
      (profile_id, permissao, acao, motivo, feito_por, concedida_por,
       secretaria_id, superintendencia_id)
    values
      (old.profile_id, old.permissao, 'revogada', v_motivo, v_autor,
       old.concedida_por, old.secretaria_id, old.superintendencia_id);
  end if;
  return old;
end $$;

drop trigger if exists permissoes_usuario_historico on public.permissoes_usuario;
create trigger permissoes_usuario_historico
  after insert or delete on public.permissoes_usuario
  for each row execute function public.trg_permissoes_historico();

alter table public.permissoes_historico enable row level security;

-- ---------------------------------------------------------------------
-- 4) Funções de permissão. "_de(pid)" = servidor (service role); as sem
--    sufixo valem para quem está logado (RLS e navegador).
-- ---------------------------------------------------------------------

-- A permissão continua valendo? Quem concedeu precisa ainda gerir a unidade
-- (comunicados: a secretaria inteira). frota_geral não passa por aqui.
create or replace function public.permissao_valida(
  concedente text, perm text, sec text, sup text
) returns boolean
language sql stable security definer set search_path = public as $$
  select concedente is not null
     and public.gere_unidade_de(
           concedente, sec,
           case when perm = 'comunicados' then null else sup end)
$$;

-- A pessoa recebeu esta permissão para a unidade (sec, sup) — ou alguma
-- acima dela —, e quem deu ainda gere essa unidade?
create or replace function public.tem_permissao_de(
  pid text, perm text, sec text, sup text
) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.permissoes_usuario x
    join public.profiles p on p.id = x.profile_id
    where x.profile_id = pid
      and x.permissao = perm
      and p.ativo
      and x.secretaria_id = sec
      and (
        x.superintendencia_id is null
        or (sup is not null
            and x.superintendencia_id in (select public.subdivisao_e_acima(sup)))
      )
      and public.permissao_valida(x.concedida_por, x.permissao,
                                  x.secretaria_id, x.superintendencia_id)
  )
$$;

-- Tem esta permissão em alguma unidade?
create or replace function public.tem_alguma_permissao_de(pid text, perm text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.permissoes_usuario x
    join public.profiles p on p.id = x.profile_id
    where x.profile_id = pid
      and x.permissao = perm
      and p.ativo
      and public.permissao_valida(x.concedida_por, x.permissao,
                                  x.secretaria_id, x.superintendencia_id)
  )
$$;

-- Pode fazer `perm` na unidade? Responsável (ou Master) sempre pode; os
-- demais, só com a permissão avulsa.
create or replace function public.pode_de(pid text, perm text, sec text, sup text)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.gere_unidade_de(pid, sec, sup)
      or public.tem_permissao_de(pid, perm, sec, sup)
$$;

-- Pode fazer `perm` neste veículo? (frota geral pode tudo de veículos)
create or replace function public.pode_no_veiculo_de(pid text, perm text, vid text)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.tem_frota_geral_de(pid) or exists (
    select 1 from public.veiculos v
    where v.id = vid
      and public.pode_de(pid, perm, v.secretaria_id, v.superintendencia_id)
  )
$$;

-- Comunicados: Master, responsável pela secretaria inteira ou permissão.
create or replace function public.pode_comunicados_de(pid text)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.eh_master_de(pid) or exists (
    select 1 from public.profiles p
    where p.id = pid
      and p.ativo
      and (
        public.gere_unidade_de(pid, p.secretaria_id, null)
        or public.tem_permissao_de(pid, 'comunicados', p.secretaria_id, p.superintendencia_id)
      )
  )
$$;

-- Versões "minhas", para a RLS e o navegador.
create or replace function public.pode(perm text, sec text, sup text)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.pode_de(public.meu_profile_id(), perm, sec, sup) $$;

create or replace function public.pode_no_veiculo(perm text, vid text)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.pode_no_veiculo_de(public.meu_profile_id(), perm, vid) $$;

create or replace function public.tenho_alguma_permissao(perm text)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.tem_alguma_permissao_de(public.meu_profile_id(), perm) $$;

create or replace function public.pode_comunicados()
returns boolean
language sql stable security definer set search_path = public as $$
  select public.pode_comunicados_de(public.meu_profile_id()) $$;

-- Pode `perm` em alguma unidade ESTRITAMENTE acima desta? (unidades)
create or replace function public.pode_acima_de(perm text, sec text, sup text)
returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when sup is null then public.eh_master()
    else public.pode(
      perm, sec, (select s.parent_id from public.superintendencias s where s.id = sup))
  end
$$;

-- Quem está logado pode conceder/revogar `perm` para esta pessoa?
create or replace function public.pode_conceder(alvo text, perm text)
returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when perm = 'frota_geral' then public.eh_master()
    else exists (
      select 1 from public.profiles a
      where a.id = alvo
        and a.id <> public.meu_profile_id()
        and a.ativo
        and not a.master
        and not public.eh_responsavel_de(a.id)
        and public.gere_unidade(a.secretaria_id, a.superintendencia_id)
        and (perm <> 'comunicados' or public.gere_unidade(a.secretaria_id, null))
    )
  end
$$;

revoke all on function public.permissao_valida(text, text, text, text) from public, anon, authenticated;
revoke all on function public.tem_permissao_de(text, text, text, text) from public, anon, authenticated;
revoke all on function public.tem_alguma_permissao_de(text, text) from public, anon, authenticated;
revoke all on function public.pode_de(text, text, text, text) from public, anon, authenticated;
revoke all on function public.pode_no_veiculo_de(text, text, text) from public, anon, authenticated;
revoke all on function public.pode_comunicados_de(text) from public, anon, authenticated;
grant execute on function public.permissao_valida(text, text, text, text) to service_role;
grant execute on function public.tem_permissao_de(text, text, text, text) to service_role;
grant execute on function public.tem_alguma_permissao_de(text, text) to service_role;
grant execute on function public.pode_de(text, text, text, text) to service_role;
grant execute on function public.pode_no_veiculo_de(text, text, text) to service_role;
grant execute on function public.pode_comunicados_de(text) to service_role;

revoke all on function public.pode(text, text, text) from public, anon;
revoke all on function public.pode_no_veiculo(text, text) from public, anon;
revoke all on function public.tenho_alguma_permissao(text) from public, anon;
revoke all on function public.pode_comunicados() from public, anon;
revoke all on function public.pode_acima_de(text, text, text) from public, anon;
revoke all on function public.pode_conceder(text, text) from public, anon;
grant execute on function public.pode(text, text, text) to authenticated;
-- A view usuarios_visiveis chama pode(); sem login ela só devolve falso, e
-- a consulta anônima tem de continuar vindo vazia em vez de dar erro.
grant execute on function public.pode(text, text, text) to anon;
grant execute on function public.pode_no_veiculo(text, text) to authenticated;
grant execute on function public.tenho_alguma_permissao(text) to authenticated;
grant execute on function public.pode_comunicados() to authenticated;
grant execute on function public.pode_acima_de(text, text, text) to authenticated;
grant execute on function public.pode_conceder(text, text) to authenticated;

-- ---------------------------------------------------------------------
-- 5) RLS de permissões e do histórico
-- ---------------------------------------------------------------------
drop policy if exists "ins_permissoes_usuario" on public.permissoes_usuario;
create policy "ins_permissoes_usuario" on public.permissoes_usuario
  for insert to authenticated with check (public.pode_conceder(profile_id, permissao));

-- Revogar: quem gere a unidade registrada na linha (nunca a si mesmo).
-- Não exige as demais condições de conceder: se a pessoa virou responsável
-- ou foi desativada depois, ainda dá para tirar o que ela tinha.
drop policy if exists "del_permissoes_usuario" on public.permissoes_usuario;
create policy "del_permissoes_usuario" on public.permissoes_usuario
  for delete to authenticated using (
    case
      when permissao = 'frota_geral' then public.eh_master()
      else profile_id <> public.meu_profile_id()
           and secretaria_id is not null
           and public.gere_unidade(secretaria_id, superintendencia_id)
    end
  );

-- Histórico: o Master, a própria pessoa e quem gere a unidade registrada.
drop policy if exists "sel_permissoes_historico" on public.permissoes_historico;
create policy "sel_permissoes_historico" on public.permissoes_historico
  for select to authenticated using (
    public.eh_master()
    or profile_id = public.meu_profile_id()
    or (secretaria_id is not null
        and public.gere_unidade(secretaria_id, superintendencia_id))
  );
-- Sem INSERT/UPDATE/DELETE: só o trigger grava.

-- ---------------------------------------------------------------------
-- 6) Queda em cascata
-- ---------------------------------------------------------------------
-- Apaga as permissões cujo concedente não gere mais a unidade.
create or replace function public.limpar_permissoes_orfas(p_motivo text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('frota.motivo_permissao', p_motivo, true);
  delete from public.permissoes_usuario x
   where x.permissao <> 'frota_geral'
     and not public.permissao_valida(x.concedida_por, x.permissao,
                                     x.secretaria_id, x.superintendencia_id);
  perform set_config('frota.motivo_permissao', '', true);
end $$;
revoke all on function public.limpar_permissoes_orfas(text) from public, anon, authenticated;

create or replace function public.trg_permissoes_concedente_saiu()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.limpar_permissoes_orfas('concedente_saiu');
  return null;
end $$;

-- Deixou de ser responsável.
drop trigger if exists unidade_responsaveis_limpa_permissoes on public.unidade_responsaveis;
create trigger unidade_responsaveis_limpa_permissoes
  after delete on public.unidade_responsaveis
  for each statement execute function public.trg_permissoes_concedente_saiu();

-- A árvore mudou (uma unidade foi movida para outro galho).
drop trigger if exists superintendencias_limpa_permissoes on public.superintendencias;
create trigger superintendencias_limpa_permissoes
  after update of parent_id, secretaria_id on public.superintendencias
  for each statement execute function public.trg_permissoes_concedente_saiu();

-- Perdeu o Master.
drop trigger if exists profiles_limpa_permissoes_master on public.profiles;
create trigger profiles_limpa_permissoes_master
  after update of master on public.profiles
  for each statement execute function public.trg_permissoes_concedente_saiu();

-- A pessoa mudou de unidade/secretaria ou foi desativada: as dela caem.
create or replace function public.trg_profiles_permissoes_pessoa()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.ativo is distinct from old.ativo and not new.ativo then
    perform set_config('frota.motivo_permissao', 'pessoa_desativada', true);
  elsif new.secretaria_id is distinct from old.secretaria_id
     or new.superintendencia_id is distinct from old.superintendencia_id then
    perform set_config('frota.motivo_permissao', 'mudou_unidade', true);
  else
    return new;
  end if;
  delete from public.permissoes_usuario
   where profile_id = new.id and permissao <> 'frota_geral';
  perform set_config('frota.motivo_permissao', '', true);
  return new;
end $$;

drop trigger if exists profiles_permissoes_pessoa on public.profiles;
create trigger profiles_permissoes_pessoa
  after update of secretaria_id, superintendencia_id, ativo on public.profiles
  for each row execute function public.trg_profiles_permissoes_pessoa();

-- Unidade excluída: registra o motivo antes do "on delete cascade".
create or replace function public.trg_superintendencias_permissoes()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('frota.motivo_permissao', 'unidade_removida', true);
  delete from public.permissoes_usuario where superintendencia_id = old.id;
  perform set_config('frota.motivo_permissao', '', true);
  return old;
end $$;

drop trigger if exists superintendencias_permissoes on public.superintendencias;
create trigger superintendencias_permissoes
  before delete on public.superintendencias
  for each row execute function public.trg_superintendencias_permissoes();

-- ---------------------------------------------------------------------
-- 7) Veículos
-- ---------------------------------------------------------------------
drop policy if exists "ins_veiculos" on public.veiculos;
create policy "ins_veiculos" on public.veiculos
  for insert to authenticated with check (
    public.tem_frota_geral()
    or public.pode('veiculos_editar', secretaria_id, superintendencia_id)
  );

drop policy if exists "upd_veiculos" on public.veiculos;
create policy "upd_veiculos" on public.veiculos
  for update to authenticated
  using (
    public.tem_frota_geral()
    or public.pode('veiculos_editar', secretaria_id, superintendencia_id)
    or public.pode('veiculos_compartilhar', secretaria_id, superintendencia_id)
    or public.pode('veiculos_manutencao', secretaria_id, superintendencia_id)
  )
  with check (
    public.tem_frota_geral()
    or public.pode('veiculos_editar', secretaria_id, superintendencia_id)
    or public.pode('veiculos_compartilhar', secretaria_id, superintendencia_id)
    or public.pode('veiculos_manutencao', secretaria_id, superintendencia_id)
  );

drop policy if exists "del_veiculos" on public.veiculos;
create policy "del_veiculos" on public.veiculos
  for delete to authenticated using (
    public.tem_frota_geral()
    or public.pode('veiculos_excluir', secretaria_id, superintendencia_id)
  );

-- Quem só tem permissão avulsa mexe só no que a permissão cobre:
-- compartilhar → secretarias_visiveis; manutenção → status; o resto → editar.
-- Só vale para escrita direta do navegador (role authenticated): os
-- triggers de status/KM rodam como dono e passam direto.
create or replace function public.guard_veiculo_campos()
returns trigger
language plpgsql set search_path = public as $$
declare
  sec text := old.secretaria_id;
  sup text := old.superintendencia_id;
begin
  if current_user <> 'authenticated' or auth.uid() is null then
    return new;
  end if;
  if public.tem_frota_geral() or public.gere_unidade(sec, sup) then
    return new;
  end if;
  if new.secretarias_visiveis is distinct from old.secretarias_visiveis
     and not public.pode('veiculos_compartilhar', sec, sup) then
    raise exception 'Sem permissão para compartilhar este veículo.'
      using errcode = '42501';
  end if;
  if new.status is distinct from old.status
     and not public.pode('veiculos_manutencao', sec, sup)
     and not public.pode('veiculos_editar', sec, sup) then
    raise exception 'Sem permissão para mudar a situação deste veículo.'
      using errcode = '42501';
  end if;
  if (to_jsonb(new) - array['secretarias_visiveis', 'status'])
       is distinct from (to_jsonb(old) - array['secretarias_visiveis', 'status'])
     and not public.pode('veiculos_editar', sec, sup) then
    raise exception 'Sem permissão para editar este veículo.'
      using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists veiculos_guard_campos on public.veiculos;
create trigger veiculos_guard_campos
  before update on public.veiculos
  for each row execute function public.guard_veiculo_campos();

-- Manutenção e defeitos relatados
drop policy if exists "wr_manutencoes" on public.manutencoes;
create policy "wr_manutencoes" on public.manutencoes
  for all to authenticated
  using (public.pode_no_veiculo('veiculos_manutencao', veiculo_id))
  with check (public.pode_no_veiculo('veiculos_manutencao', veiculo_id));

drop policy if exists "upd_relatos" on public.relatos_veiculo;
create policy "upd_relatos" on public.relatos_veiculo
  for update to authenticated
  using (public.pode_no_veiculo('veiculos_manutencao', veiculo_id))
  with check (public.pode_no_veiculo('veiculos_manutencao', veiculo_id));

-- ---------------------------------------------------------------------
-- 8) Reservas
-- ---------------------------------------------------------------------
-- Reservar por outro: o solicitante é da minha unidade (ou abaixo) e o
-- veículo é um que eu enxergo.
create or replace function public.pessoa_no_meu_escopo(perm text, pid text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = pid
      and public.pode(perm, p.secretaria_id, p.superintendencia_id)
  )
$$;
revoke all on function public.pessoa_no_meu_escopo(text, text) from public, anon;
grant execute on function public.pessoa_no_meu_escopo(text, text) to authenticated;

drop policy if exists "ins_agendamentos_permissao" on public.agendamentos;
create policy "ins_agendamentos_permissao" on public.agendamentos
  for insert to authenticated with check (
    public.pessoa_no_meu_escopo('reservas_por_outro', solicitante_id)
    and veiculo_id in (select id from public.veiculos)
  );

drop policy if exists "upd_agendamentos_permissao" on public.agendamentos;
create policy "upd_agendamentos_permissao" on public.agendamentos
  for update to authenticated
  using (
    public.pode_no_veiculo('reservas_editar', veiculo_id)
    or public.pode_no_veiculo('reservas_aprovar', veiculo_id)
  )
  with check (
    public.pode_no_veiculo('reservas_editar', veiculo_id)
    or public.pode_no_veiculo('reservas_aprovar', veiculo_id)
  );

drop policy if exists "del_agendamentos_permissao" on public.agendamentos;
create policy "del_agendamentos_permissao" on public.agendamentos
  for delete to authenticated
  using (public.pode_no_veiculo('reservas_excluir', veiculo_id));

-- Confirmar (0012): além de quem gere o veículo, o solicitante e o
-- motorista, também quem tem "aprovar reservas".
create or replace function public.guard_agendamento_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = old.status then return new; end if;
  if auth.uid() is null then return new; end if; -- contexto server (/api)
  if public.eh_master() then return new; end if; -- master corrige tudo

  if new.status = 'confirmado'
     and not public.gestor_do_veiculo(new.veiculo_id)
     and not public.pode_no_veiculo('reservas_aprovar', new.veiculo_id)
     and new.solicitante_id is distinct from public.meu_profile_id()
     and new.motorista_id is distinct from public.meu_profile_id() then
    raise exception 'Sem permissão para confirmar esta reserva.'
      using errcode = '42501';
  end if;

  if new.status = 'em_andamento'
     and old.status not in ('confirmado','em_andamento') then
    raise exception 'Só é possível iniciar uma reserva confirmada.'
      using errcode = '42501';
  end if;

  if new.status = 'concluido'
     and old.status not in ('em_andamento','concluido') then
    raise exception 'Só é possível concluir uma viagem em andamento.'
      using errcode = '42501';
  end if;

  return new;
end $$;

-- Quem só pode APROVAR (sem editar, sem gerir o veículo e sem ser dono ou
-- motorista da reserva) muda só a situação: pendente → confirmado/cancelado.
create or replace function public.guard_agendamento_aprovador()
returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user <> 'authenticated' or auth.uid() is null then
    return new;
  end if;
  if public.eh_master()
     or public.gestor_do_veiculo(old.veiculo_id)
     or old.solicitante_id = public.meu_profile_id()
     or old.motorista_id is not distinct from public.meu_profile_id()
     or public.pode_no_veiculo('reservas_editar', old.veiculo_id) then
    return new;
  end if;
  if (to_jsonb(new) - 'status') is distinct from (to_jsonb(old) - 'status')
     or old.status <> 'pendente'
     or new.status not in ('confirmado', 'cancelado') then
    raise exception 'Você só pode aprovar ou recusar reservas pendentes.'
      using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists agendamentos_guard_aprovador on public.agendamentos;
create trigger agendamentos_guard_aprovador
  before update on public.agendamentos
  for each row execute function public.guard_agendamento_aprovador();

-- Relatórios: "Uso pela sua equipe" também para quem tem a permissão.
create or replace function public.reserva_da_minha_equipe(
  p_solicitante text,
  p_motorista text,
  p_passageiros jsonb
) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.profiles p
    where (
        p.id = p_solicitante
        or p.id = p_motorista
        or p.id in (
          select coalesce(x ->> 'usuarioId', x ->> 'usuario_id')
          from jsonb_array_elements(coalesce(p_passageiros, '[]'::jsonb)) x
          where x ->> 'tipo' = 'usuario'
        )
      )
      and public.pode('relatorios', p.secretaria_id, p.superintendencia_id)
  )
$$;

drop policy if exists "sel_agendamentos" on public.agendamentos;
create policy "sel_agendamentos" on public.agendamentos
  for select to authenticated using (
    public.eh_master()
    or public.eh_portaria()
    or solicitante_id = public.meu_profile_id()
    or motorista_id = public.meu_profile_id()
    or veiculo_id in (select id from public.veiculos)
    or (
      (public.sou_responsavel() or public.tenho_alguma_permissao('relatorios'))
      and public.reserva_da_minha_equipe(solicitante_id, motorista_id, passageiros)
    )
  );

-- ---------------------------------------------------------------------
-- 9) Unidades (subdivisões): criar/editar/excluir abaixo da sua unidade.
--    Nomear responsáveis continua só com quem gere acima (0019).
-- ---------------------------------------------------------------------
drop policy if exists "ins_superintendencias" on public.superintendencias;
create policy "ins_superintendencias" on public.superintendencias
  for insert to authenticated
  with check (public.pode('unidades_editar', secretaria_id, parent_id));

drop policy if exists "upd_superintendencias" on public.superintendencias;
create policy "upd_superintendencias" on public.superintendencias
  for update to authenticated
  using (public.pode_acima_de('unidades_editar', secretaria_id, id))
  with check (public.pode('unidades_editar', secretaria_id, parent_id));

drop policy if exists "del_superintendencias" on public.superintendencias;
create policy "del_superintendencias" on public.superintendencias
  for delete to authenticated
  using (public.pode_acima_de('unidades_editar', secretaria_id, id));

-- ---------------------------------------------------------------------
-- 10) Comunicados por secretaria
--     Quem pode: Master, responsável pela secretaria inteira ou permissão.
--     A própria secretaria vai sempre junto; pode marcar outras. Cada um só
--     edita/apaga os comunicados da própria secretaria.
-- ---------------------------------------------------------------------
alter table public.comunicados
  add column if not exists secretaria_id text
    references public.secretarias(id) on delete set null;

create or replace function public.trg_comunicados_autor()
returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.criado_por := public.meu_profile_id();
    new.secretaria_id := public.minha_secretaria();
  elsif not public.eh_master() then
    new.criado_por := old.criado_por;
    new.secretaria_id := old.secretaria_id;
  end if;
  return new;
end $$;

drop trigger if exists comunicados_autor on public.comunicados;
create trigger comunicados_autor
  before insert or update on public.comunicados
  for each row execute function public.trg_comunicados_autor();

drop policy if exists "sel_comunicados" on public.comunicados;
create policy "sel_comunicados" on public.comunicados
  for select to authenticated using (
    public.eh_master()
    or publico_alvo = 'todos'
    or public.minha_secretaria() = any(secretarias)
    or (secretaria_id = public.minha_secretaria() and public.pode_comunicados())
  );

drop policy if exists "wr_comunicados" on public.comunicados;
drop policy if exists "ins_comunicados" on public.comunicados;
create policy "ins_comunicados" on public.comunicados
  for insert to authenticated with check (
    public.eh_master()
    or (
      public.pode_comunicados()
      and publico_alvo = 'secretarias'
      and public.minha_secretaria() = any(secretarias)
    )
  );

drop policy if exists "upd_comunicados" on public.comunicados;
create policy "upd_comunicados" on public.comunicados
  for update to authenticated
  using (
    public.eh_master()
    or (public.pode_comunicados() and secretaria_id = public.minha_secretaria())
  )
  with check (
    public.eh_master()
    or (
      public.pode_comunicados()
      and secretaria_id = public.minha_secretaria()
      and publico_alvo = 'secretarias'
      and public.minha_secretaria() = any(secretarias)
    )
  );

drop policy if exists "del_comunicados" on public.comunicados;
create policy "del_comunicados" on public.comunicados
  for delete to authenticated using (
    public.eh_master()
    or (public.pode_comunicados() and secretaria_id = public.minha_secretaria())
  );

-- ---------------------------------------------------------------------
-- 11) Pessoas: CPF/MASP também para quem cadastra/edita pessoas da unidade
--     (senão o formulário salvaria o CPF mascarado). + coluna ativo.
-- ---------------------------------------------------------------------
create or replace view public.usuarios_visiveis
with (security_invoker = true) as
select
  p.id,
  p.auth_user_id,
  p.nome,
  p.email,
  p.cargo,
  p.funcao_id,
  p.perfil,
  p.hierarquia,
  p.secretaria_id,
  p.superintendencia_id,
  p.telefone,
  p.cnh_categoria,
  p.cnh_numero,
  p.cnh_validade,
  p.foto_url,
  p.criado_em,
  case
    when p.auth_user_id = auth.uid()
      or public.pode('pessoas_editar', p.secretaria_id, p.superintendencia_id)
    then p.cpf else ''
  end as cpf,
  case
    when p.auth_user_id = auth.uid()
      or public.pode('pessoas_editar', p.secretaria_id, p.superintendencia_id)
    then p.masp else ''
  end as masp,
  p.master,
  p.ativo
from public.profiles p;

grant select on public.usuarios_visiveis to authenticated;

-- Quem enviou vê quem deu ciência nos comunicados da sua secretaria.
drop policy if exists "sel_comunicados_vistos" on public.comunicados_vistos;
create policy "sel_comunicados_vistos" on public.comunicados_vistos
  for select to authenticated using (
    public.eh_master()
    or profile_id = public.meu_profile_id()
    or exists (
      select 1 from public.comunicados c
      where c.id = comunicado_id
        and c.secretaria_id = public.minha_secretaria()
        and public.pode_comunicados()
    )
  );
