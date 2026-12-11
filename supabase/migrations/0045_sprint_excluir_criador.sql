-- Excluir uma sprint: além do Master, quem criou a sprint também pode
-- (pedido do Ramon em 11/12/2026). Apagar leva junto participantes, ciclos
-- de trabalho e tarefas (on delete cascade). O gestor que não criou
-- continua só arquivando.
drop policy if exists "del_sprints" on public.sprints;
create policy "del_sprints" on public.sprints
  for delete to authenticated using (
    public.eh_master()
    or (public.sprint_modulo_ok() and criada_por = public.meu_profile_id())
  );
