-- =====================================================================
-- CGA — migration 0036: módulo Sprint
-- =====================================================================
-- Ver docs/modulos/sprint.md. Não muda nada para quem usa a frota.
--
--   • sprints               : o quadro de trabalho (nome, colunas, tipos de
--                             atividade, unidade dona). Quem cria vira gestor.
--   • sprint_participantes  : quem participa, de qualquer secretaria; gestor
--                             e "pode abrir a semana" são papéis da sprint.
--                             Uma pessoa pode estar em várias sprints.
--   • sprint_semanas        : as semanas (períodos) abertas dentro da sprint.
--   • sprint_tarefas        : os cartões.
--
-- Quem cria sprint: Master, ou quem é responsável por alguma unidade ou tem
-- "Gerir sprints" (sprint.gerir), com o módulo ligado na unidade dele.
-- Quem vê: participantes, Master e quem tem sprint.ver_secretaria (ou é
-- responsável) na unidade dona ou acima. Todos os participantes editam
-- tarefas; excluir é de quem criou e do gestor.
--
-- Tabelas em public pelo mesmo motivo do Ponto (0033): a API só enxerga o
-- schema public.
--
-- Idempotente. Pré-requisitos: 0001..0035 aplicadas.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Catálogo
-- ---------------------------------------------------------------------
insert into public.modulos (id, nome, descricao, icone, ordem, disponivel) values
  ('sprint', 'Sprint', 'Quadros de tarefas com participantes de qualquer equipe.', 'kanban', 2, false)
on conflict (id) do update set
  nome = excluded.nome, descricao = excluded.descricao, icone = excluded.icone;
-- "disponivel" não é sobrescrito (o piloto liga e rodar de novo não desliga).

update public.permissoes_catalogo set
  rotulo = 'Criar sprints',
  descricao = 'Cria sprints, escolhe quem participa e acompanha as que gere.'
where chave = 'sprint.gerir';
update public.permissoes_catalogo set
  descricao = 'Acompanha, só vendo, as sprints criadas na unidade e nas de baixo.'
where chave = 'sprint.ver_secretaria';

-- ---------------------------------------------------------------------
-- 2) Tabelas
-- ---------------------------------------------------------------------
create or replace function public.hoje_lavras() returns date
  language sql stable as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

-- Colunas: [{id, nome, cor, papel}], papel = ideias | normal | entregue.
-- De 1 a 12 colunas, ids únicos, exatamente uma "entregue", no máximo uma "ideias".
create or replace function public.sprint_colunas_validas(c jsonb) returns boolean
language sql immutable as $$
  select jsonb_typeof(c) = 'array'
     and jsonb_array_length(c) between 1 and 12
     and not exists (
       select 1 from jsonb_array_elements(c) e
       where jsonb_typeof(e) <> 'object'
          or coalesce(trim(e->>'id'), '') = ''
          or coalesce(trim(e->>'nome'), '') = ''
          or length(e->>'nome') > 40
          or coalesce(e->>'papel', '') not in ('ideias', 'normal', 'entregue'))
     and (select count(distinct e->>'id') from jsonb_array_elements(c) e) = jsonb_array_length(c)
     and (select count(*) from jsonb_array_elements(c) e where e->>'papel' = 'entregue') = 1
     and (select count(*) from jsonb_array_elements(c) e where e->>'papel' = 'ideias') <= 1
$$;

-- Tipos de atividade: [{id, nome, cor, secao}], até 20.
create or replace function public.sprint_tipos_validos(t jsonb) returns boolean
language sql immutable as $$
  select jsonb_typeof(t) = 'array'
     and jsonb_array_length(t) <= 20
     and not exists (
       select 1 from jsonb_array_elements(t) e
       where jsonb_typeof(e) <> 'object'
          or coalesce(trim(e->>'id'), '') = ''
          or coalesce(trim(e->>'nome'), '') = ''
          or length(e->>'nome') > 60
          or length(coalesce(e->>'secao', '')) > 200)
     and (select count(distinct e->>'id') from jsonb_array_elements(t) e) = jsonb_array_length(t)
$$;

create or replace function public.sprint_papel_coluna(c jsonb, coluna text) returns text
language sql immutable as $$
  select e->>'papel' from jsonb_array_elements(c) e where e->>'id' = coluna limit 1
$$;

create table if not exists public.sprints (
  id                  text primary key default public.novo_id(),
  nome                text not null,
  secretaria_id       text not null references public.secretarias(id),
  superintendencia_id text references public.superintendencias(id) on delete set null,
  colunas             jsonb not null,
  tipos               jsonb not null default '[]'::jsonb,
  arquivada_em        timestamptz,
  criada_por          text references public.profiles(id) on delete set null,
  criada_em           timestamptz not null default now(),
  constraint sprints_nome check (length(trim(nome)) between 1 and 120),
  constraint sprints_colunas check (public.sprint_colunas_validas(colunas)),
  constraint sprints_tipos check (public.sprint_tipos_validos(tipos))
);
create index if not exists sprints_dona on public.sprints (secretaria_id, superintendencia_id);

create table if not exists public.sprint_participantes (
  sprint_id      text not null references public.sprints(id) on delete cascade,
  profile_id     text not null references public.profiles(id) on delete cascade,
  gestor         boolean not null default false,
  abre_semana    boolean not null default false,
  adicionado_por text references public.profiles(id) on delete set null,
  adicionado_em  timestamptz not null default now(),
  primary key (sprint_id, profile_id)
);
create index if not exists sprint_participantes_pessoa on public.sprint_participantes (profile_id);

create table if not exists public.sprint_semanas (
  id         text primary key default public.novo_id(),
  sprint_id  text not null references public.sprints(id) on delete cascade,
  inicio     date not null,
  fim        date not null,
  aberta_por text references public.profiles(id) on delete set null,
  aberta_em  timestamptz not null default now(),
  constraint sprint_semanas_datas check (fim >= inicio and fim - inicio <= 62)
);
create index if not exists sprint_semanas_sprint on public.sprint_semanas (sprint_id, aberta_em desc);

create table if not exists public.sprint_tarefas (
  id            text primary key default public.novo_id(),
  sprint_id     text not null references public.sprints(id) on delete cascade,
  titulo        text not null,
  coluna        text not null,
  prioridade    text,
  tipo          text,
  responsaveis  text[] not null default '{}',
  inicio        date,
  fim           date,
  concluido_em  date,
  no_historico  boolean not null default false,
  obs           text,
  conteudo      text,
  criada_por    text references public.profiles(id) on delete set null,
  criada_em     timestamptz not null default now(),
  atualizada_por text references public.profiles(id) on delete set null,
  atualizada_em timestamptz not null default now(),
  id_antigo     text,
  constraint sprint_tarefas_titulo check (length(trim(titulo)) between 1 and 300),
  constraint sprint_tarefas_prioridade check (prioridade is null or prioridade in ('urgente', 'alta', 'media', 'baixa', 'irrelevante')),
  constraint sprint_tarefas_textos check (length(coalesce(obs, '')) <= 4000 and length(coalesce(conteudo, '')) <= 20000),
  constraint sprint_tarefas_datas check (inicio is null or fim is null or fim >= inicio),
  constraint sprint_tarefas_resp check (cardinality(responsaveis) <= 30)
);
create index if not exists sprint_tarefas_sprint on public.sprint_tarefas (sprint_id, no_historico);
create index if not exists sprint_tarefas_resp on public.sprint_tarefas using gin (responsaveis);
create unique index if not exists sprint_tarefas_id_antigo on public.sprint_tarefas (sprint_id, id_antigo) where id_antigo is not null;

-- ---------------------------------------------------------------------
-- 3) Quem pode o quê
-- ---------------------------------------------------------------------
create or replace function public.sprint_modulo_ok() returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.modulos m where m.id = 'sprint' and m.disponivel) $$;

create or replace function public.sprint_participo(sid text) returns boolean
  language sql stable security definer set search_path = public as $$
  select public.sprint_modulo_ok() and exists (
    select 1 from public.sprint_participantes x
    join public.profiles p on p.id = x.profile_id and p.ativo
    where x.sprint_id = sid and x.profile_id = public.meu_profile_id()) $$;

create or replace function public.sprint_gestor(sid text) returns boolean
  language sql stable security definer set search_path = public as $$
  select public.eh_master() or (public.sprint_modulo_ok() and exists (
    select 1 from public.sprint_participantes x
    join public.profiles p on p.id = x.profile_id and p.ativo
    where x.sprint_id = sid and x.profile_id = public.meu_profile_id() and x.gestor)) $$;

create or replace function public.sprint_abre_semana(sid text) returns boolean
  language sql stable security definer set search_path = public as $$
  select public.sprint_gestor(sid) or (public.sprint_modulo_ok() and exists (
    select 1 from public.sprint_participantes x
    join public.profiles p on p.id = x.profile_id and p.ativo
    where x.sprint_id = sid and x.profile_id = public.meu_profile_id() and x.abre_semana)) $$;

-- Acompanha de cima: sprint.ver_secretaria (ou responsável) na unidade dona.
create or replace function public.sprint_acompanho(sid text) returns boolean
  language sql stable security definer set search_path = public as $$
  select public.sprint_modulo_ok() and exists (
    select 1 from public.sprints s
    where s.id = sid
      and public.pode('sprint.ver_secretaria', s.secretaria_id, s.superintendencia_id)) $$;

create or replace function public.sprint_posso_ver(sid text) returns boolean
  language sql stable security definer set search_path = public as $$
  select public.eh_master() or public.sprint_participo(sid) or public.sprint_acompanho(sid) $$;

create or replace function public.sprint_posso_criar() returns boolean
  language sql stable security definer set search_path = public as $$
  select public.eh_master() or (public.sprint_modulo_ok() and exists (
    select 1 from public.profiles p
    where p.id = public.meu_profile_id() and p.ativo
      and public.modulo_ligado_unidade(p.secretaria_id, p.superintendencia_id, 'sprint')
      and (public.sou_responsavel() or public.tenho_alguma_permissao('sprint.gerir')))) $$;

-- ---------------------------------------------------------------------
-- 4) Gatilhos
-- ---------------------------------------------------------------------
-- Sprint: dona e autoria não mudam; não apaga coluna que ainda tem tarefa.
create or replace function public.trg_sprints_guarda() returns trigger
language plpgsql security definer set search_path = public as $$
declare col text;
begin
  if tg_op = 'UPDATE' then
    new.secretaria_id := old.secretaria_id;
    new.superintendencia_id := old.superintendencia_id;
    new.criada_por := old.criada_por;
    new.criada_em := old.criada_em;
    select t.coluna into col
      from public.sprint_tarefas t
     where t.sprint_id = new.id and not t.no_historico
       and public.sprint_papel_coluna(new.colunas, t.coluna) is null
     limit 1;
    if col is not null then
      raise exception 'Mova as tarefas da coluna "%" antes de apagá-la.',
        coalesce((select e->>'nome' from jsonb_array_elements(old.colunas) e
                  where e->>'id' = col limit 1), col)
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists sprints_guarda on public.sprints;
create trigger sprints_guarda before update on public.sprints
  for each row execute function public.trg_sprints_guarda();

-- Participantes: só pessoa ativa entra; sempre fica pelo menos um gestor.
create or replace function public.trg_sprint_participantes_guarda() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    if tg_op = 'INSERT' then
      if not exists (select 1 from public.profiles p where p.id = new.profile_id and p.ativo) then
        raise exception 'Essa pessoa não está ativa na CGA.' using errcode = 'P0001';
      end if;
      new.adicionado_por := coalesce(public.meu_profile_id(), new.adicionado_por);
    else
      new.sprint_id := old.sprint_id;
      new.profile_id := old.profile_id;
    end if;
    if new.gestor then new.abre_semana := true; end if;
  end if;
  -- apagar a sprint inteira (cascata) não passa pela regra do gestor
  if pg_trigger_depth() = 1 and tg_op in ('UPDATE', 'DELETE') and old.gestor
     and (tg_op = 'DELETE' or not new.gestor)
     and not exists (select 1 from public.sprint_participantes x
                     where x.sprint_id = old.sprint_id and x.gestor
                       and x.profile_id <> old.profile_id) then
    raise exception 'A sprint precisa de pelo menos um gestor.' using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists sprint_participantes_guarda on public.sprint_participantes;
create trigger sprint_participantes_guarda
  before insert or update or delete on public.sprint_participantes
  for each row execute function public.trg_sprint_participantes_guarda();

-- Tarefas: carimbo, data de entrega, coluna válida, responsáveis da sprint.
create or replace function public.trg_sprint_tarefas_guarda() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  cols jsonb;
  papel text;
  eu text := public.meu_profile_id();
  novos text[];
begin
  if tg_op = 'UPDATE' then
    new.sprint_id := old.sprint_id;
    new.criada_por := old.criada_por;
    new.criada_em := old.criada_em;
    new.id_antigo := old.id_antigo;
  end if;
  select s.colunas into cols from public.sprints s where s.id = new.sprint_id;
  papel := public.sprint_papel_coluna(cols, new.coluna);
  if papel is null then
    raise exception 'Coluna inexistente nesta sprint.' using errcode = 'P0001';
  end if;
  if new.tipo is not null and not exists (
       select 1 from public.sprints s, jsonb_array_elements(s.tipos) e
       where s.id = new.sprint_id and e->>'id' = new.tipo) then
    new.tipo := null;
  end if;
  new.responsaveis := array(select distinct unnest(new.responsaveis));

  if eu is not null then
    -- Quem está logado (não a importação): carimbo e responsáveis da sprint.
    if tg_op = 'INSERT' then new.criada_por := eu; new.criada_em := now(); end if;
    new.atualizada_por := eu;
    new.atualizada_em := now();
    novos := array(select unnest(new.responsaveis)
                   except select unnest(case when tg_op = 'UPDATE' then old.responsaveis else '{}'::text[] end));
    if exists (select 1 from unnest(novos) r
               where not exists (select 1 from public.sprint_participantes x
                                 where x.sprint_id = new.sprint_id and x.profile_id = r)) then
      raise exception 'Só dá para atribuir a tarefa a quem participa da sprint.' using errcode = 'P0001';
    end if;
  end if;

  if papel = 'entregue' then
    new.concluido_em := coalesce(new.concluido_em,
      case when tg_op = 'UPDATE' then old.concluido_em end, public.hoje_lavras());
  elsif not new.no_historico then
    new.concluido_em := null;
  end if;
  return new;
end $$;
drop trigger if exists sprint_tarefas_guarda on public.sprint_tarefas;
create trigger sprint_tarefas_guarda before insert or update on public.sprint_tarefas
  for each row execute function public.trg_sprint_tarefas_guarda();

-- ---------------------------------------------------------------------
-- 5) RLS
-- ---------------------------------------------------------------------
alter table public.sprints              enable row level security;
alter table public.sprint_participantes enable row level security;
alter table public.sprint_semanas       enable row level security;
alter table public.sprint_tarefas       enable row level security;

drop policy if exists "sel_sprints" on public.sprints;
create policy "sel_sprints" on public.sprints
  for select to authenticated using (public.sprint_posso_ver(id));
-- Criar só por sprint_criar(). Apagar só o Master (o gestor arquiva).
drop policy if exists "upd_sprints" on public.sprints;
create policy "upd_sprints" on public.sprints
  for update to authenticated using (public.sprint_gestor(id)) with check (public.sprint_gestor(id));
drop policy if exists "del_sprints" on public.sprints;
create policy "del_sprints" on public.sprints
  for delete to authenticated using (public.eh_master());

drop policy if exists "sel_sprint_participantes" on public.sprint_participantes;
create policy "sel_sprint_participantes" on public.sprint_participantes
  for select to authenticated using (public.sprint_posso_ver(sprint_id));
drop policy if exists "ins_sprint_participantes" on public.sprint_participantes;
create policy "ins_sprint_participantes" on public.sprint_participantes
  for insert to authenticated with check (public.sprint_gestor(sprint_id));
drop policy if exists "upd_sprint_participantes" on public.sprint_participantes;
create policy "upd_sprint_participantes" on public.sprint_participantes
  for update to authenticated using (public.sprint_gestor(sprint_id)) with check (public.sprint_gestor(sprint_id));
drop policy if exists "del_sprint_participantes" on public.sprint_participantes;
create policy "del_sprint_participantes" on public.sprint_participantes
  for delete to authenticated using (public.sprint_gestor(sprint_id));

drop policy if exists "sel_sprint_semanas" on public.sprint_semanas;
create policy "sel_sprint_semanas" on public.sprint_semanas
  for select to authenticated using (public.sprint_posso_ver(sprint_id));
-- Semanas só pelas funções.

drop policy if exists "sel_sprint_tarefas" on public.sprint_tarefas;
create policy "sel_sprint_tarefas" on public.sprint_tarefas
  for select to authenticated using (public.sprint_posso_ver(sprint_id));
drop policy if exists "ins_sprint_tarefas" on public.sprint_tarefas;
create policy "ins_sprint_tarefas" on public.sprint_tarefas
  for insert to authenticated with check (public.sprint_participo(sprint_id) or public.sprint_gestor(sprint_id));
drop policy if exists "upd_sprint_tarefas" on public.sprint_tarefas;
create policy "upd_sprint_tarefas" on public.sprint_tarefas
  for update to authenticated
  using (public.sprint_participo(sprint_id) or public.sprint_gestor(sprint_id))
  with check (public.sprint_participo(sprint_id) or public.sprint_gestor(sprint_id));
drop policy if exists "del_sprint_tarefas" on public.sprint_tarefas;
create policy "del_sprint_tarefas" on public.sprint_tarefas
  for delete to authenticated using (
    public.sprint_gestor(sprint_id)
    or (criada_por = public.meu_profile_id() and public.sprint_participo(sprint_id)));

-- ---------------------------------------------------------------------
-- 6) Funções para as telas
-- ---------------------------------------------------------------------

-- Cria a sprint, põe quem criou como gestor, os participantes e a 1ª semana.
create or replace function public.sprint_criar(
  p_nome text, p_colunas jsonb, p_tipos jsonb, p_participantes text[],
  p_inicio date, p_fim date)
returns text
language plpgsql security definer set search_path = public as $$
declare
  eu text := public.meu_profile_id();
  sid text;
  sec text; sup text;
begin
  if not public.sprint_posso_criar() then
    raise exception 'Você não pode criar sprints.' using errcode = '42501';
  end if;
  select p.secretaria_id, p.superintendencia_id into sec, sup from public.profiles p where p.id = eu;
  insert into public.sprints (nome, secretaria_id, superintendencia_id, colunas, tipos, criada_por)
  values (trim(p_nome), sec, sup, p_colunas, coalesce(p_tipos, '[]'::jsonb), eu)
  returning id into sid;
  insert into public.sprint_participantes (sprint_id, profile_id, gestor, abre_semana, adicionado_por)
  values (sid, eu, true, true, eu);
  insert into public.sprint_participantes (sprint_id, profile_id, adicionado_por)
  select sid, p.id, eu from public.profiles p
   where p.id = any (coalesce(p_participantes, '{}')) and p.id <> eu and p.ativo
  on conflict do nothing;
  if p_inicio is not null and p_fim is not null then
    insert into public.sprint_semanas (sprint_id, inicio, fim, aberta_por)
    values (sid, p_inicio, p_fim, eu);
  end if;
  return sid;
end $$;

-- Manda as entregues (fora do Histórico) para o Histórico.
create or replace function public.sprint_arquivar_concluidas(sid text)
returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.sprint_gestor(sid) then
    raise exception 'Só o gestor manda tarefas para o Histórico.' using errcode = '42501';
  end if;
  update public.sprint_tarefas t set no_historico = true
    from public.sprints s
   where s.id = sid and t.sprint_id = sid and not t.no_historico
     and public.sprint_papel_coluna(s.colunas, t.coluna) = 'entregue';
  get diagnostics n = row_count;
  return n;
end $$;

-- Abre a semana (gestor ou quem tem "pode abrir a semana").
create or replace function public.sprint_abrir_semana(sid text, p_inicio date, p_fim date, p_arquivar boolean)
returns text
language plpgsql security definer set search_path = public as $$
declare wid text;
begin
  if not public.sprint_abre_semana(sid) then
    raise exception 'Você não pode abrir a semana desta sprint.' using errcode = '42501';
  end if;
  if p_arquivar then
    update public.sprint_tarefas t set no_historico = true
      from public.sprints s
     where s.id = sid and t.sprint_id = sid and not t.no_historico
       and public.sprint_papel_coluna(s.colunas, t.coluna) = 'entregue';
  end if;
  insert into public.sprint_semanas (sprint_id, inicio, fim, aberta_por)
  values (sid, p_inicio, p_fim, public.meu_profile_id())
  returning id into wid;
  return wid;
end $$;

-- As sprints que a pessoa vê, com os números dos cartões.
create or replace function public.sprint_minhas()
returns table (
  id text, nome text, sou_gestor boolean, participo boolean, arquivada_em timestamptz,
  unidade text, semana_inicio date, semana_fim date, participantes integer,
  abertas integer, atrasadas integer, entregues_semana integer, compromisso integer)
language sql stable security definer set search_path = public as $$
  with eu as (select public.meu_profile_id() as pid, public.hoje_lavras() as hoje),
  vis as (
    select s.* from public.sprints s
    where public.eh_master()
       or exists (select 1 from public.sprint_participantes x, eu
                  where x.sprint_id = s.id and x.profile_id = eu.pid)
       or public.pode('sprint.ver_secretaria', s.secretaria_id, s.superintendencia_id)
  )
  select s.id, s.nome,
         coalesce(x.gestor, false) or public.eh_master(),
         x.profile_id is not null,
         s.arquivada_em,
         coalesce(u.sigla, sec.sigla),
         w.inicio, w.fim,
         (select count(*)::int from public.sprint_participantes y where y.sprint_id = s.id),
         (select count(*)::int from public.sprint_tarefas t
           where t.sprint_id = s.id and not t.no_historico
             and public.sprint_papel_coluna(s.colunas, t.coluna) <> 'entregue'),
         (select count(*)::int from public.sprint_tarefas t, eu
           where t.sprint_id = s.id and not t.no_historico and t.fim < eu.hoje
             and public.sprint_papel_coluna(s.colunas, t.coluna) not in ('entregue', 'ideias')),
         (select count(*)::int from public.sprint_tarefas t
           where t.sprint_id = s.id and w.inicio is not null
             and t.concluido_em between w.inicio and w.fim),
         (select count(*)::int from public.sprint_tarefas t
           where t.sprint_id = s.id and w.inicio is not null
             and ((t.concluido_em between w.inicio and w.fim)
               or (not t.no_historico and t.fim <= w.fim
                   and public.sprint_papel_coluna(s.colunas, t.coluna) = 'normal')))
  from vis s
  cross join eu
  left join public.sprint_participantes x on x.sprint_id = s.id and x.profile_id = eu.pid
  left join public.secretarias sec on sec.id = s.secretaria_id
  left join public.superintendencias u on u.id = s.superintendencia_id
  left join lateral (
    select w.inicio, w.fim from public.sprint_semanas w
    where w.sprint_id = s.id order by w.aberta_em desc limit 1
  ) w on true
  where public.sprint_modulo_ok() or public.eh_master()
  order by s.arquivada_em nulls first, coalesce(x.gestor, false) desc, s.nome
$$;

-- Pessoas da sprint (participantes e quem ainda é responsável por tarefa).
create or replace function public.sprint_pessoas(sid text)
returns table (
  id text, nome text, cargo text, foto_url text, unidade text,
  participa boolean, gestor boolean, abre_semana boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.nome, nullif(p.cargo, ''), p.foto_url,
         coalesce(u.sigla, sec.sigla),
         x.profile_id is not null, coalesce(x.gestor, false), coalesce(x.abre_semana, false)
  from public.profiles p
  left join public.sprint_participantes x on x.sprint_id = sid and x.profile_id = p.id
  left join public.secretarias sec on sec.id = p.secretaria_id
  left join public.superintendencias u on u.id = p.superintendencia_id
  where public.sprint_posso_ver(sid)
    and (x.profile_id is not null
         or p.id in (select unnest(t.responsaveis) from public.sprint_tarefas t where t.sprint_id = sid))
  order by x.profile_id is null, p.nome
$$;

create or replace function public.sem_acento(t text) returns text
  language sql immutable as $$
  select translate(t, 'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ',
                      'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC') $$;

-- Busca de pessoas para pôr na sprint (nome ou MASP; ou só a minha unidade).
-- Não devolve CPF, MASP, e-mail nem telefone.
create or replace function public.sprint_buscar_pessoas(termo text, so_minha_unidade boolean default false)
returns table (id text, nome text, cargo text, foto_url text, unidade text)
language sql stable security definer set search_path = public as $$
  with eu as (select p.* from public.profiles p where p.id = public.meu_profile_id())
  select p.id, p.nome, nullif(p.cargo, ''), p.foto_url, coalesce(u.sigla, sec.sigla)
  from public.profiles p
  cross join eu
  left join public.secretarias sec on sec.id = p.secretaria_id
  left join public.superintendencias u on u.id = p.superintendencia_id
  where p.ativo
    and (public.sprint_posso_criar()
         or exists (select 1 from public.sprint_participantes x
                    where x.profile_id = eu.id and x.gestor))
    and case
      when so_minha_unidade then
        p.secretaria_id = eu.secretaria_id
        and p.superintendencia_id is not distinct from eu.superintendencia_id
      else length(trim(coalesce(termo, ''))) >= 2 and (
        public.sem_acento(lower(p.nome)) like '%' || public.sem_acento(lower(trim(termo))) || '%'
        or (p.masp <> '' and p.masp = trim(termo)))
    end
  order by p.nome
  limit 30
$$;

-- ---------------------------------------------------------------------
-- 7) Permissões das funções
-- ---------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'public.sprint_modulo_ok()', 'public.sprint_participo(text)', 'public.sprint_gestor(text)',
    'public.sprint_abre_semana(text)', 'public.sprint_acompanho(text)', 'public.sprint_posso_ver(text)',
    'public.sprint_posso_criar()',
    'public.sprint_criar(text, jsonb, jsonb, text[], date, date)',
    'public.sprint_arquivar_concluidas(text)', 'public.sprint_abrir_semana(text, date, date, boolean)',
    'public.sprint_minhas()', 'public.sprint_pessoas(text)', 'public.sprint_buscar_pessoas(text, boolean)']
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
  foreach f in array array[
    'public.trg_sprints_guarda()', 'public.trg_sprint_participantes_guarda()',
    'public.trg_sprint_tarefas_guarda()']
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
