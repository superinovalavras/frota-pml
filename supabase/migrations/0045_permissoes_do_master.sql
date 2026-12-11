-- =====================================================================
-- CGA — migration 0045: permissões que só o Master dá (lote 3 da revisão)
-- =====================================================================
-- Decisões do Ramon de 12/12/2026 (RELATORIO.md da revisão, P1, P10, P12):
--
--   • P10 "Atualizar as tabelas das consultas" deixa de vir de graça para
--     quem é responsável: só o Master, ou quem recebeu dele a permissão.
--   • P12 "Resetar senha" sai de "Editar pessoas": permissão própria
--     (nucleo.senha_resetar), que só o Master dá. Vale para a unidade da
--     pessoa e as de baixo, como as outras.
--   • P1  "Ver relatórios da frota" por setores: o Master escolhe, pessoa a
--     pessoa, de quais unidades ela puxa relatório (tabela
--     relatorios_setores). A tela Relatórios lê esses dados pela função
--     relatorio_dados(), sem abrir os veículos de outros setores para
--     reserva.
--
-- Organização: permissões com so_master = true saem do quadro de
-- permissões da Equipe e ficam juntas em Configurações > Acessos. Só o
-- Master concede e revoga, e uma linha dessas só vale se quem deu era
-- Master (permissao_valida).
--
-- Idempotente. Pré-requisitos: 0001..0044 aplicadas.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Catálogo
-- ---------------------------------------------------------------------
insert into public.permissoes_catalogo
  (chave, modulo_id, area, rotulo, descricao, chave_legada, ordem, so_master) values
  ('nucleo.senha_resetar', 'nucleo', 'pessoas', 'Resetar senha',
   'Gera uma senha provisória para colegas da unidade que não conseguem entrar. Não vale para Master, responsáveis nem quem tem a frota geral.',
   null, 15, true)
on conflict (chave) do update set
  modulo_id = excluded.modulo_id, area = excluded.area, rotulo = excluded.rotulo,
  descricao = excluded.descricao, chave_legada = excluded.chave_legada,
  ordem = excluded.ordem, so_master = excluded.so_master;

update public.permissoes_catalogo set
  so_master = true,
  descricao = 'Troca as planilhas de zoneamento e de cadastro imobiliário usadas nas consultas da cidade inteira.'
where chave = 'consultas.atualizar';

update public.permissoes_catalogo set
  descricao = 'Vê as reservas da equipe da unidade. A página Relatórios é liberada à parte, pelo Master, por setores.'
where chave = 'frota.relatorios';

-- ---------------------------------------------------------------------
-- 2) Uma permissão "só do Master" só vale se quem deu era Master
-- ---------------------------------------------------------------------
create or replace function public.permissao_valida(
  concedente text, perm text, sec text, sup text
) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  v_chave text := public.chave_permissao(perm);
  v_sup   text := case when v_chave = 'nucleo.comunicados' then null else sup end;
begin
  if concedente is null then
    return false;
  end if;
  if exists (select 1 from public.permissoes_catalogo c
              where c.chave = v_chave and c.so_master) then
    return public.eh_master_de(concedente);
  end if;
  if public.gere_unidade_de(concedente, sec, v_sup) then
    return true;
  end if;
  -- plpgsql garante a ordem: a "Distribuir" nunca chega a esta linha
  -- (só vale se dada por responsável), então não há recursão.
  if v_chave = 'nucleo.permissoes_conceder' then
    return false;
  end if;
  return public.tem_permissao_de(concedente, 'nucleo.permissoes_conceder', sec, v_sup);
end $$;

-- Revogar: as "só do Master" só o Master tira.
drop policy if exists "del_permissoes_usuario" on public.permissoes_usuario;
create policy "del_permissoes_usuario" on public.permissoes_usuario
  for delete to authenticated using (
    case
      when exists (select 1 from public.permissoes_catalogo c
                    where c.chave = public.chave_permissao(permissao)
                      and c.so_master)
        then public.eh_master()
      else profile_id <> public.meu_profile_id()
           and secretaria_id is not null
           and (
             public.gere_unidade(secretaria_id, superintendencia_id)
             or (public.chave_permissao(permissao) <> 'nucleo.permissoes_conceder'
                 and public.pode('nucleo.permissoes_conceder',
                                 secretaria_id, superintendencia_id))
           )
    end
  );

-- "Atualizar consultas" dada antes por quem não era Master deixa de valer:
-- apaga a linha (o histórico registra a remoção).
delete from public.permissoes_usuario x
 where public.chave_permissao(x.permissao) = 'consultas.atualizar'
   and not public.eh_master_de(x.concedida_por);

-- ---------------------------------------------------------------------
-- 3) Consultas: ser responsável não basta mais para trocar as planilhas
-- ---------------------------------------------------------------------
create or replace function public.consultas_pode_atualizar()
returns boolean
language sql stable security definer set search_path = public as $$
  select public.eh_master() or (
    public.consultas_liberado()
    and public.tenho_alguma_permissao('consultas.atualizar')
  )
$$;
revoke all on function public.consultas_pode_atualizar() from public, anon;
grant execute on function public.consultas_pode_atualizar() to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 4) Resetar senha: Master ou a permissão própria, na unidade da pessoa
--    (o servidor usa esta função; o app confere os outros limites)
-- ---------------------------------------------------------------------
create or replace function public.pode_resetar_senha_de(pid text, alvo text)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.eh_master_de(pid) or exists (
    select 1 from public.profiles a
    where a.id = alvo
      and a.id <> pid
      and not a.master
      and not public.eh_responsavel_de(a.id)
      and not public.tem_frota_geral_de(a.id)
      and public.tem_permissao_de(pid, 'nucleo.senha_resetar',
                                  a.secretaria_id, a.superintendencia_id)
  )
$$;
revoke all on function public.pode_resetar_senha_de(text, text) from public, anon, authenticated;
grant execute on function public.pode_resetar_senha_de(text, text) to service_role;

-- ---------------------------------------------------------------------
-- 5) Relatórios da frota por setores
-- ---------------------------------------------------------------------
create table if not exists public.relatorios_setores (
  id                  text primary key default public.novo_id(),
  profile_id          text not null references public.profiles(id) on delete cascade,
  secretaria_id       text not null references public.secretarias(id) on delete cascade,
  -- nulo = a secretaria inteira
  superintendencia_id text references public.superintendencias(id) on delete cascade,
  concedida_por       text references public.profiles(id) on delete set null,
  criado_em           timestamptz not null default now()
);
create unique index if not exists uq_relatorios_setores
  on public.relatorios_setores (profile_id, secretaria_id, coalesce(superintendencia_id, ''));

create or replace function public.trg_relatorios_setores()
returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null then
    new.concedida_por := public.meu_profile_id();
  end if;
  return new;
end $$;
drop trigger if exists relatorios_setores_autor on public.relatorios_setores;
create trigger relatorios_setores_autor
  before insert on public.relatorios_setores
  for each row execute function public.trg_relatorios_setores();

alter table public.relatorios_setores enable row level security;
drop policy if exists "sel_relatorios_setores" on public.relatorios_setores;
create policy "sel_relatorios_setores" on public.relatorios_setores
  for select to authenticated using (
    public.eh_master() or profile_id = public.meu_profile_id()
  );
drop policy if exists "ins_relatorios_setores" on public.relatorios_setores;
create policy "ins_relatorios_setores" on public.relatorios_setores
  for insert to authenticated with check (public.eh_master());
drop policy if exists "del_relatorios_setores" on public.relatorios_setores;
create policy "del_relatorios_setores" on public.relatorios_setores
  for delete to authenticated using (public.eh_master());
grant select, insert, delete on public.relatorios_setores to authenticated;

-- A unidade (sec, sup) está dentro de algum setor liberado para pid?
create or replace function public.relatorio_ve_unidade_de(pid text, sec text, sup text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.relatorios_setores r
    join public.profiles p on p.id = r.profile_id and p.ativo
    where r.profile_id = pid
      and r.secretaria_id = sec
      and (
        r.superintendencia_id is null
        or (sup is not null
            and r.superintendencia_id in (select public.subdivisao_e_acima(sup)))
      )
  )
$$;
revoke all on function public.relatorio_ve_unidade_de(text, text, text) from public, anon, authenticated;
grant execute on function public.relatorio_ve_unidade_de(text, text, text) to service_role;

-- Dados da página Relatórios para quem recebeu setores: os veículos desses
-- setores, as reservas deles e as reservas de quem é desses setores (em
-- qualquer carro), mais o básico das pessoas envolvidas (sem CPF, MASP,
-- e-mail nem CNH). Quem não tem setor recebe listas vazias.
create or replace function public.relatorio_dados()
returns jsonb
language sql stable security definer set search_path = public as $$
  with eu as (
    select p.id from public.profiles p
    where p.id = public.meu_profile_id() and p.ativo
  ),
  carros as (
    select v.* from public.veiculos v, eu
    where public.relatorio_ve_unidade_de(eu.id, v.secretaria_id, v.superintendencia_id)
  ),
  gente as (
    select p.id from public.profiles p, eu
    where public.relatorio_ve_unidade_de(eu.id, p.secretaria_id, p.superintendencia_id)
  ),
  reservas as (
    select a.* from public.agendamentos a
    where a.veiculo_id in (select id from carros)
       or a.solicitante_id in (select id from gente)
       or a.motorista_id in (select id from gente)
       or exists (
         select 1 from jsonb_array_elements(coalesce(a.passageiros, '[]'::jsonb)) e
         where coalesce(e->>'usuarioId', e->>'usuario_id') in (select id from gente)
       )
  ),
  envolvidos as (
    select solicitante_id as id from reservas
    union select motorista_id from reservas where motorista_id is not null
    union select coalesce(e->>'usuarioId', e->>'usuario_id')
      from reservas, jsonb_array_elements(coalesce(reservas.passageiros, '[]'::jsonb)) e
     where coalesce(e->>'usuarioId', e->>'usuario_id') is not null
    union select id from gente
  ),
  outros_carros as (
    select v.* from public.veiculos v
    where v.id in (select veiculo_id from reservas)
      and v.id not in (select id from carros)
  )
  select jsonb_build_object(
    -- ids dos carros dos setores (a visão "frota" usa só estes)
    'veiculos_dos_setores', coalesce((select jsonb_agg(v.id) from carros v), '[]'::jsonb),
    'veiculos', coalesce((
      select jsonb_agg(v) from (select * from carros union all select * from outros_carros) v
    ), '[]'::jsonb),
    'agendamentos', coalesce((select jsonb_agg(a) from reservas a), '[]'::jsonb),
    'pessoas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'nome', p.nome, 'cargo', p.cargo, 'funcao_id', p.funcao_id,
        'perfil', p.perfil, 'hierarquia', p.hierarquia,
        'secretaria_id', p.secretaria_id, 'superintendencia_id', p.superintendencia_id,
        'foto_url', p.foto_url, 'ativo', p.ativo))
      from public.profiles p where p.id in (select id from envolvidos)
    ), '[]'::jsonb)
  )
  from eu
$$;
revoke all on function public.relatorio_dados() from public, anon;
grant execute on function public.relatorio_dados() to authenticated, service_role;
