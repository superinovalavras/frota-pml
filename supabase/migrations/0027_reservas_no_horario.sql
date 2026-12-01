-- =====================================================================
-- FROTA PML — migration 0027: reserva que chegou no horário é histórico;
-- portaria pela permissão avulsa; carro visível para quem substitui
-- =====================================================================
-- 1) Decisão do Ramon (01/12/2026): reserva que não foi excluída antes do
--    horário de saída fica no nome de quem reservou e vai para o histórico,
--    mesmo que a viagem não tenha sido registrada. A partir do horário de
--    saída, quem não gere o veículo:
--      • não apaga a reserva;
--      • não altera nada nela, a não ser iniciar a viagem (check-in) ou
--        confirmar uma pendente.
--    Quem gere o veículo (ou tem "editar reservas" nele) e o Master
--    continuam podendo corrigir. As rotas do servidor (auth.uid() nulo)
--    passam direto e fazem a própria conferência.
--
-- 2) eh_portaria() passa a valer também para quem recebeu a permissão
--    avulsa "Portaria" (0023). Antes só a função Portaria contava, e essa
--    pessoa via o painel mas não as reservas de todas as secretarias.
--
-- 3) veiculo_visivel_de(pessoa, veículo): a mesma regra de "quem enxerga o
--    carro" (veiculo_visivel, 0020), para uma pessoa qualquer. Só o
--    servidor usa (rota de substituir por hierarquia).
--
-- Idempotente. Pré-requisitos: 0023 e 0026 aplicadas.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Guarda do horário
-- ---------------------------------------------------------------------
create or replace function public.guard_agendamento_horario()
returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is null or public.eh_master() then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  -- Só vale para reservas que ainda não saíram e cujo horário já chegou.
  -- (Viagem em andamento/concluída já é protegida pela 0026.)
  if old.status not in ('pendente', 'confirmado') or old.inicio > now() then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if public.gestor_do_veiculo(old.veiculo_id)
     or public.pode_no_veiculo('reservas_editar', old.veiculo_id) then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if public.pode_no_veiculo('reservas_excluir', old.veiculo_id) then
      return old;
    end if;
    raise exception 'O horário desta reserva já chegou: ela faz parte do histórico e não pode mais ser apagada.'
      using errcode = '42501';
  end if;

  -- Check-in: a 0026 confere que só entram os dados da saída.
  if new.status = 'em_andamento' then
    return new;
  end if;

  -- Nada mudou (o app às vezes regrava a linha inteira) ou só confirmou
  -- uma pendente.
  if (to_jsonb(new) - array['status', 'criado_em', 'inicio', 'fim'])
       is not distinct from (to_jsonb(old) - array['status', 'criado_em', 'inicio', 'fim'])
     and date_trunc('second', new.inicio) = date_trunc('second', old.inicio)
     and date_trunc('second', new.fim)    = date_trunc('second', old.fim)
     and (new.status = old.status
          or (old.status = 'pendente' and new.status = 'confirmado')) then
    return new;
  end if;

  raise exception 'O horário desta reserva já chegou: só quem gere o veículo pode alterá-la.'
    using errcode = '42501';
end $$;

drop trigger if exists agendamentos_guard_horario on public.agendamentos;
create trigger agendamentos_guard_horario
  before update or delete on public.agendamentos
  for each row execute function public.guard_agendamento_horario();

-- ---------------------------------------------------------------------
-- 2) Portaria: função OU permissão avulsa
-- ---------------------------------------------------------------------
create or replace function public.eh_portaria() returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce(
    (select perfil = 'portaria' from public.profiles
      where auth_user_id = auth.uid() limit 1),
    false)
  or public.tem_alguma_permissao_de(public.meu_profile_id(), 'portaria') $$;

-- ---------------------------------------------------------------------
-- 3) Carro visível para uma pessoa (mesma regra de veiculo_visivel, sem
--    a portaria, que enxerga tudo só para conferir saídas)
-- ---------------------------------------------------------------------
create or replace function public.veiculo_visivel_de(pid text, vid text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.veiculos v
    join public.profiles p on p.id = pid
    where v.id = vid
      and (
        public.eh_master_de(pid)
        or public.tem_frota_geral_de(pid)
        or p.secretaria_id = any(v.secretarias_visiveis)
        or (
          v.secretaria_id = p.secretaria_id
          and (
            v.superintendencia_id is null
            or v.superintendencia_id in (
              select public.subdivisao_e_acima(p.superintendencia_id))
            or public.gere_unidade_de(pid, v.secretaria_id, v.superintendencia_id)
          )
        )
      )
  )
$$;
revoke all on function public.veiculo_visivel_de(text, text) from public, anon, authenticated;
grant execute on function public.veiculo_visivel_de(text, text) to service_role;
