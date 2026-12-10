-- =====================================================================
-- CGA — migration 0037: frentes e tempo real na Sprint
-- =====================================================================
-- Ver docs/modulos/sprint.md. Não muda nada para quem usa a frota.
--
-- Cada sprint passa a ter uma lista de frentes (como os tipos de atividade:
-- [{id, nome, cor}]), e cada tarefa pode ter uma. A primeira frente da lista
-- é a padrão: tarefa nova já vem com ela e o cartão não mostra a etiqueta.
-- Sprint sem frente nenhuma não mostra o campo.
-- Frente que não existe na sprint vira null (igual ao tipo).

alter table public.sprints
  add column if not exists frentes jsonb not null default '[]'::jsonb;
alter table public.sprints drop constraint if exists sprints_frentes_lista;
alter table public.sprints
  add constraint sprints_frentes_lista check (jsonb_typeof(frentes) = 'array' and jsonb_array_length(frentes) <= 20);

alter table public.sprint_tarefas
  add column if not exists frente text;

-- Gatilho das tarefas: o mesmo da 0036, mais a conferência da frente.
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
  if new.frente is not null and not exists (
       select 1 from public.sprints s, jsonb_array_elements(s.frentes) e
       where s.id = new.sprint_id and e->>'id' = new.frente) then
    new.frente := null;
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

-- Tempo real: o quadro escuta as mudanças da própria sprint (a RLS vale
-- também aqui: cada um só recebe o que pode ver).
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['sprints', 'sprint_participantes', 'sprint_semanas', 'sprint_tarefas'] loop
      if not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
