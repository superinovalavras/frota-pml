-- 0041 — Sprint: quem não é gestor não mexe no Histórico nem na data de
-- conclusão; sprint arquivada fica só para leitura.
--
-- • "no_historico" muda só pelo gestor da sprint (ou pelo Master). Quem pode
--   abrir a semana ainda manda as entregues para o Histórico, que é o que
--   sprint_abrir_semana faz.
-- • "concluido_em" é carimbado pelo banco quando a tarefa entra numa coluna
--   de entregue. Só o gestor pode corrigir a data à mão.
-- • Sprint arquivada não aceita criar, alterar nem apagar tarefa. A
--   importação (sem pessoa logada) segue livre.

create or replace function public.trg_sprint_tarefas_guarda() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  cols jsonb;
  arquivada timestamptz;
  papel text;
  eu text := public.meu_profile_id();
  gestor boolean;
  novos text[];
begin
  if tg_op = 'UPDATE' then
    new.sprint_id := old.sprint_id;
    new.criada_por := old.criada_por;
    new.criada_em := old.criada_em;
    new.id_antigo := old.id_antigo;
  end if;
  select s.colunas, s.arquivada_em into cols, arquivada
    from public.sprints s where s.id = new.sprint_id;
  if eu is not null and arquivada is not null then
    raise exception 'Esta sprint está arquivada. Volte com ela antes de mexer nas tarefas.'
      using errcode = 'P0001';
  end if;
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

    gestor := public.sprint_gestor(new.sprint_id);
    if not gestor then
      -- Histórico: só o gestor; quem abre a semana pode mandar entregue para lá.
      if tg_op = 'INSERT' then
        new.no_historico := false;
      elsif new.no_historico is distinct from old.no_historico
            and not (new.no_historico and papel = 'entregue'
                     and public.sprint_abre_semana(new.sprint_id)) then
        new.no_historico := old.no_historico;
      end if;
      -- Data de conclusão: o banco decide (abaixo), a pessoa não escolhe.
      new.concluido_em := case when tg_op = 'UPDATE' then old.concluido_em end;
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

-- Apagar tarefa de sprint arquivada também não pode (apagar a sprint
-- inteira, que leva as tarefas junto, segue valendo: profundidade > 1).
create or replace function public.trg_sprint_tarefas_apagar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if pg_trigger_depth() = 1 and public.meu_profile_id() is not null and exists (
       select 1 from public.sprints s
        where s.id = old.sprint_id and s.arquivada_em is not null) then
    raise exception 'Esta sprint está arquivada. Volte com ela antes de mexer nas tarefas.'
      using errcode = 'P0001';
  end if;
  return old;
end $$;
drop trigger if exists sprint_tarefas_apagar on public.sprint_tarefas;
create trigger sprint_tarefas_apagar before delete on public.sprint_tarefas
  for each row execute function public.trg_sprint_tarefas_apagar();

revoke all on function public.trg_sprint_tarefas_guarda() from public, anon, authenticated;
revoke all on function public.trg_sprint_tarefas_apagar() from public, anon, authenticated;
