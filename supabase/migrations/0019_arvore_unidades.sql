-- =====================================================================
-- FROTA PML — migration 0019: árvore de unidades e responsáveis (fase 1)
-- =====================================================================
-- 1) Subdivisões em árvore. A tabela `superintendencias` passa a guardar
--    QUALQUER subdivisão de uma secretaria (subsecretaria, superintendência,
--    diretoria, setor...). `parent_id` aponta para a subdivisão de cima;
--    nulo = fica direto abaixo do secretário. Pessoas e veículos continuam
--    apontando para `superintendencia_id` — agora em qualquer nível.
--
-- 2) Responsáveis (gestores) por unidade, vários por unidade.
--    superintendencia_id nulo = responsável pela secretaria inteira.
--    Quem gere uma unidade gere tudo abaixo dela. Só se nomeia responsável
--    ABAIXO da própria unidade; responsável de secretaria, só o Master.
--
-- 3) Quem é perfil "gestor" hoje vira responsável da própria secretaria,
--    para ninguém perder acesso. As demais regras de acesso (veículos,
--    reservas, pessoas) ainda NÃO usam a árvore — isso é a fase 2.
--
-- Idempotente. Pré-requisito: 0003 e 0016 aplicadas.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Subdivisões em árvore
-- ---------------------------------------------------------------------
alter table public.superintendencias
  add column if not exists parent_id text
    references public.superintendencias(id) on delete set null,
  add column if not exists tipo text not null default 'superintendencia';

alter table public.superintendencias
  drop constraint if exists superintendencias_tipo_check;
alter table public.superintendencias
  add constraint superintendencias_tipo_check
  check (tipo in ('subsecretaria','superintendencia','diretoria','setor','outro'));

create index if not exists idx_superintendencias_parent
  on public.superintendencias(parent_id);

-- A própria subdivisão e todas as de cima (até a raiz da secretaria).
create or replace function public.subdivisao_e_acima(sup text)
returns setof text
language sql stable security definer set search_path = public as $$
  with recursive cadeia(id, parent_id) as (
    select s.id, s.parent_id from public.superintendencias s where s.id = sup
    union
    select s.id, s.parent_id
    from public.superintendencias s
    join cadeia c on s.id = c.parent_id
  )
  select id from cadeia
$$;

-- A própria subdivisão e todas as de baixo.
create or replace function public.subdivisao_e_abaixo(sup text)
returns setof text
language sql stable security definer set search_path = public as $$
  with recursive galho(id) as (
    select s.id from public.superintendencias s where s.id = sup
    union
    select s.id
    from public.superintendencias s
    join galho g on s.parent_id = g.id
  )
  select id from galho
$$;

-- Pai na mesma secretaria e sem ciclo (não pode ficar abaixo de si mesma
-- nem de uma subdivisão que está abaixo dela).
create or replace function public.trg_superintendencias_arvore()
returns trigger
language plpgsql set search_path = public as $$
begin
  if new.parent_id is null then
    return new;
  end if;
  if new.parent_id = new.id then
    raise exception 'Uma subdivisão não pode ficar abaixo de si mesma.';
  end if;
  if not exists (
    select 1 from public.superintendencias p
    where p.id = new.parent_id and p.secretaria_id = new.secretaria_id
  ) then
    raise exception 'A subdivisão de cima precisa ser da mesma secretaria.';
  end if;
  if tg_op = 'UPDATE'
     and new.parent_id in (select public.subdivisao_e_abaixo(new.id)) then
    raise exception 'Não é possível colocar uma subdivisão abaixo de uma que está abaixo dela.';
  end if;
  return new;
end $$;

-- Ao excluir uma subdivisão, as de baixo sobem um nível (ficam abaixo da
-- de cima dela), em vez de irem parar direto abaixo do secretário.
create or replace function public.trg_superintendencias_sobe_filhas()
returns trigger
language plpgsql set search_path = public as $$
begin
  update public.superintendencias
     set parent_id = old.parent_id
   where parent_id = old.id;
  return old;
end $$;

drop trigger if exists superintendencias_sobe_filhas on public.superintendencias;
create trigger superintendencias_sobe_filhas
  before delete on public.superintendencias
  for each row execute function public.trg_superintendencias_sobe_filhas();

drop trigger if exists superintendencias_arvore on public.superintendencias;
create trigger superintendencias_arvore
  before insert or update of parent_id, secretaria_id on public.superintendencias
  for each row execute function public.trg_superintendencias_arvore();

-- ---------------------------------------------------------------------
-- 2) Responsáveis por unidade
-- ---------------------------------------------------------------------
create table if not exists public.unidade_responsaveis (
  id                  text primary key default public.novo_id(),
  secretaria_id       text not null references public.secretarias(id) on delete cascade,
  superintendencia_id text references public.superintendencias(id) on delete cascade,
  profile_id          text not null references public.profiles(id) on delete cascade,
  nomeado_por         text references public.profiles(id) on delete set null,
  criado_em           timestamptz not null default now()
);

create unique index if not exists uq_unidade_responsaveis
  on public.unidade_responsaveis (secretaria_id, coalesce(superintendencia_id, ''), profile_id);
create index if not exists idx_unidade_responsaveis_profile
  on public.unidade_responsaveis (profile_id);

-- Eu gero esta unidade (ela mesma ou alguma acima dela)?
-- sup nulo = a secretaria inteira.
create or replace function public.gere_unidade(sec text, sup text)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.eh_master() or exists (
    select 1 from public.unidade_responsaveis r
    where r.profile_id = public.meu_profile_id()
      and r.secretaria_id = sec
      and (
        r.superintendencia_id is null
        or (sup is not null
            and r.superintendencia_id in (select public.subdivisao_e_acima(sup)))
      )
  )
$$;

-- Eu gero alguma unidade ESTRITAMENTE acima desta?
-- (para a secretaria em si, só o Master)
create or replace function public.gere_acima_de(sec text, sup text)
returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when sup is null then public.eh_master()
    else public.gere_unidade(
      sec, (select s.parent_id from public.superintendencias s where s.id = sup))
  end
$$;

-- Coerência: a unidade é da secretaria informada, o responsável está lotado
-- nela, e `nomeado_por` é sempre quem fez a operação.
create or replace function public.trg_unidade_responsaveis()
returns trigger
language plpgsql set search_path = public as $$
begin
  if new.superintendencia_id is not null and not exists (
    select 1 from public.superintendencias s
    where s.id = new.superintendencia_id and s.secretaria_id = new.secretaria_id
  ) then
    raise exception 'A unidade não pertence a esta secretaria.';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = new.profile_id and p.secretaria_id = new.secretaria_id
  ) then
    raise exception 'O responsável precisa estar lotado nesta secretaria.';
  end if;
  if auth.uid() is not null then
    new.nomeado_por := public.meu_profile_id();
  end if;
  return new;
end $$;

drop trigger if exists unidade_responsaveis_coerencia on public.unidade_responsaveis;
create trigger unidade_responsaveis_coerencia
  before insert or update on public.unidade_responsaveis
  for each row execute function public.trg_unidade_responsaveis();

alter table public.unidade_responsaveis enable row level security;

drop policy if exists "sel_unidade_responsaveis" on public.unidade_responsaveis;
create policy "sel_unidade_responsaveis" on public.unidade_responsaveis
  for select to authenticated using (true);

drop policy if exists "ins_unidade_responsaveis" on public.unidade_responsaveis;
create policy "ins_unidade_responsaveis" on public.unidade_responsaveis
  for insert to authenticated
  with check (public.gere_acima_de(secretaria_id, superintendencia_id));

drop policy if exists "del_unidade_responsaveis" on public.unidade_responsaveis;
create policy "del_unidade_responsaveis" on public.unidade_responsaveis
  for delete to authenticated
  using (public.gere_acima_de(secretaria_id, superintendencia_id));

-- Sem UPDATE: para trocar, remove e nomeia de novo.

-- ---------------------------------------------------------------------
-- Subdivisões: além do Master, quem gere acima pode criar/editar/excluir.
-- Criar: precisa gerir a unidade onde a nova vai ficar (parent).
-- Editar/excluir: precisa gerir algo acima da subdivisão.
-- ---------------------------------------------------------------------
drop policy if exists "wr_superintendencias" on public.superintendencias;
drop policy if exists "ins_superintendencias" on public.superintendencias;
create policy "ins_superintendencias" on public.superintendencias
  for insert to authenticated
  with check (public.gere_unidade(secretaria_id, parent_id));
drop policy if exists "upd_superintendencias" on public.superintendencias;
create policy "upd_superintendencias" on public.superintendencias
  for update to authenticated
  using (public.gere_acima_de(secretaria_id, id))
  with check (public.gere_unidade(secretaria_id, parent_id));
drop policy if exists "del_superintendencias" on public.superintendencias;
create policy "del_superintendencias" on public.superintendencias
  for delete to authenticated
  using (public.gere_acima_de(secretaria_id, id));

-- ---------------------------------------------------------------------
-- 3) Gestores de hoje viram responsáveis da própria secretaria
-- ---------------------------------------------------------------------
insert into public.unidade_responsaveis (secretaria_id, superintendencia_id, profile_id)
select p.secretaria_id, null, p.id
from public.profiles p
where p.perfil = 'gestor'
on conflict do nothing;
