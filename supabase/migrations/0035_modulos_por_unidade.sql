-- =====================================================================
-- CGA — migration 0035: módulo ligado por unidade
-- =====================================================================
-- Até aqui um módulo só ligava para a secretaria inteira. Agora também
-- liga para uma unidade (subsecretaria, superintendência, setor…), e vale
-- para ela e para as de baixo. Ex.: as Consultas só para a Sala Mineira,
-- dentro do Desenvolvimento Econômico, sem a SUBPRU e a Inovação.
--
--   • unidade_modulos           : módulos ligados por unidade (só o Master).
--   • modulo_ligado_unidade()   : ligado na secretaria OU na unidade da
--                                 pessoa ou em alguma acima dela.
--   • ponto_ligado_de, consultas_liberado e pode_conceder passam a usar
--     a regra nova. Ligado por secretaria continua igual: nada muda para a
--     Frota (que segue ligada em todas as secretarias e não liga por unidade).
--
-- Idempotente. Pré-requisitos: 0001..0034 aplicadas.
-- =====================================================================

create table if not exists public.unidade_modulos (
  superintendencia_id text not null references public.superintendencias(id) on delete cascade,
  modulo_id           text not null references public.modulos(id) on delete cascade,
  ligado_por          text references public.profiles(id) on delete set null,
  ligado_em           timestamptz not null default now(),
  primary key (superintendencia_id, modulo_id)
);

-- O núcleo vale sempre e a Frota é ligada por secretaria.
alter table public.unidade_modulos
  drop constraint if exists unidade_modulos_so_ferramentas;
alter table public.unidade_modulos
  add constraint unidade_modulos_so_ferramentas check (modulo_id not in ('nucleo', 'frota'));

create index if not exists unidade_modulos_modulo on public.unidade_modulos (modulo_id);

-- Quem ligou (a mesma função da secretaria_modulos serve: só preenche ligado_por).
drop trigger if exists unidade_modulos_autor on public.unidade_modulos;
create trigger unidade_modulos_autor
  before insert on public.unidade_modulos
  for each row execute function public.trg_secretaria_modulos_autor();

alter table public.unidade_modulos enable row level security;
drop policy if exists "sel_unidade_modulos" on public.unidade_modulos;
create policy "sel_unidade_modulos" on public.unidade_modulos
  for select to authenticated using (true);
drop policy if exists "ins_unidade_modulos" on public.unidade_modulos;
create policy "ins_unidade_modulos" on public.unidade_modulos
  for insert to authenticated with check (
    public.eh_master()
    and exists (select 1 from public.modulos m
                where m.id = modulo_id and m.disponivel)
  );
drop policy if exists "del_unidade_modulos" on public.unidade_modulos;
create policy "del_unidade_modulos" on public.unidade_modulos
  for delete to authenticated using (public.eh_master());

-- O módulo vale para quem está nesta secretaria/unidade? (núcleo: sempre)
create or replace function public.modulo_ligado_unidade(sec text, sup text, modulo text)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.modulo_ligado(sec, modulo)
      or (sup is not null and exists (
            select 1 from public.unidade_modulos u
            where u.modulo_id = modulo
              and u.superintendencia_id in (select public.subdivisao_e_acima(sup))
          ))
$$;
revoke all on function public.modulo_ligado_unidade(text, text, text) from public, anon;
grant execute on function public.modulo_ligado_unidade(text, text, text) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Quem usa a regra (mesmo corpo de antes; só troca modulo_ligado)
-- ---------------------------------------------------------------------

-- 0033: o Ponto vale para esta pessoa?
create or replace function public.ponto_ligado_de(pid text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.profiles p
    join public.modulos m on m.id = 'ponto' and m.disponivel
    where p.id = pid
      and p.ativo
      and public.modulo_ligado_unidade(p.secretaria_id, p.superintendencia_id, 'ponto')
  )
$$;

-- 0034: quem consulta.
create or replace function public.consultas_liberado()
returns boolean
language sql stable security definer set search_path = public as $$
  select public.eh_master() or exists (
    select 1
    from public.profiles p
    join public.modulos m on m.id = 'consultas' and m.disponivel
    where p.id = public.meu_profile_id()
      and p.ativo
      and public.modulo_ligado_unidade(p.secretaria_id, p.superintendencia_id, 'consultas')
  )
$$;

-- 0031: dar uma permissão só vale se o módulo dela vale para a pessoa.
create or replace function public.pode_conceder(alvo text, perm text)
returns boolean
language sql stable security definer set search_path = public as $$
  with c as (
    select k.chave, k.modulo_id, k.so_master
      from public.permissoes_catalogo k
     where k.chave = perm or k.chave_legada = perm
     limit 1
  )
  select case
    when not exists (select 1 from c) then false
    when (select so_master from c) then public.eh_master()
    else exists (
      select 1 from public.profiles a
      where a.id = alvo
        and a.id <> public.meu_profile_id()
        and a.ativo
        and not a.master
        and not public.eh_responsavel_de(a.id)
        and public.modulo_ligado_unidade(a.secretaria_id, a.superintendencia_id,
                                         (select modulo_id from c))
        and (
          -- responsável (ou Master)
          (public.gere_unidade(a.secretaria_id, a.superintendencia_id)
           and ((select chave from c) <> 'nucleo.comunicados'
                or public.gere_unidade(a.secretaria_id, null)))
          or
          -- "Distribuir permissões" delegada
          ((select chave from c) <> 'nucleo.permissoes_conceder'
           and public.pode('nucleo.permissoes_conceder', a.secretaria_id,
                 case when (select chave from c) = 'nucleo.comunicados'
                      then null else a.superintendencia_id end)
           and (case when (select chave from c) = 'nucleo.comunicados'
                     then public.pode_comunicados()
                     else public.pode((select chave from c),
                                      a.secretaria_id, a.superintendencia_id)
                end))
        )
    )
  end
$$;
