-- =====================================================================
-- FROTA PML — migration 0029: carro compartilhado pede aprovação da dona;
-- lista de permissões só da própria secretaria; excluir só quem gere
-- =====================================================================
-- Decisões do Ramon (01/12/2026):
--
-- 1) Carro compartilhado: quando quem reserva é de OUTRA secretaria (não a
--    dona do carro), a reserva fica pendente até alguém que aprova pelo
--    carro confirmar: quem gere o veículo (responsável da secretaria dona,
--    o Transporte/frota geral, o Master) ou quem tem "aprovar reservas"
--    na unidade do carro. O próprio solicitante e o motorista não
--    confirmam nesse caso. Dentro da secretaria dona continua como antes
--    (o solicitante pode confirmar a própria reserva, 0012).
--
-- 2) Quem tem permissão avulsa e quem é responsável por unidade: cada um
--    vê só os da própria secretaria (mais os próprios). Master e frota
--    geral continuam vendo todos.
--
-- 3) Excluir reserva (apaga sem rastro) passa a ser só de quem gere o
--    veículo, de quem tem "excluir reservas" nele e do Master. O
--    solicitante tira a reserva pelo "Cancelar", que fica registrado.
--
-- Master e contexto do servidor (auth.uid() nulo) passam direto.
-- Idempotente. Pré-requisitos: 0023 e 0026 aplicadas.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Ajudantes
-- ---------------------------------------------------------------------
-- O solicitante é de outra secretaria que não a dona do carro?
create or replace function public.reserva_de_fora(p_solicitante text, p_veiculo text)
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select s.secretaria_id <> v.secretaria_id
       from public.profiles s, public.veiculos v
      where s.id = p_solicitante and v.id = p_veiculo),
    false)
$$;
revoke all on function public.reserva_de_fora(text, text) from public, anon;
grant execute on function public.reserva_de_fora(text, text) to authenticated;

-- Quem está logado aprova reservas deste carro?
create or replace function public.aprova_no_veiculo(p_veiculo text)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.gestor_do_veiculo(p_veiculo)
      or public.pode_no_veiculo('reservas_aprovar', p_veiculo)
$$;
revoke all on function public.aprova_no_veiculo(text) from public, anon;
grant execute on function public.aprova_no_veiculo(text) to authenticated;

-- A pessoa é da minha secretaria?
create or replace function public.pessoa_da_minha_secretaria(pid text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = pid and p.secretaria_id = public.minha_secretaria()
  )
$$;
revoke all on function public.pessoa_da_minha_secretaria(text) from public, anon;
grant execute on function public.pessoa_da_minha_secretaria(text) to authenticated;

-- ---------------------------------------------------------------------
-- 1a) Confirmar (substitui a versão da 0023): reserva de fora só por quem
--     aprova pelo carro.
-- ---------------------------------------------------------------------
create or replace function public.guard_agendamento_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = old.status then return new; end if;
  if auth.uid() is null then return new; end if; -- contexto server (/api)
  if public.eh_master() then return new; end if; -- master corrige tudo

  if new.status = 'confirmado'
     and not public.aprova_no_veiculo(new.veiculo_id)
     and (
       public.reserva_de_fora(new.solicitante_id, new.veiculo_id)
       or (new.solicitante_id is distinct from public.meu_profile_id()
           and new.motorista_id is distinct from public.meu_profile_id())
     ) then
    raise exception 'Esta reserva precisa ser aprovada por quem gere o veículo.'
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

-- ---------------------------------------------------------------------
-- 1b) Criar: reserva de fora nasce pendente (a menos que quem cria aprove
--     pelo carro). Ajusta em vez de recusar, para a tela não quebrar.
-- ---------------------------------------------------------------------
create or replace function public.guard_agendamento_compartilhado()
returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is null or public.eh_master() then return new; end if;
  -- Upsert de reserva que já existe: quem confere é o gatilho de update.
  if exists (select 1 from public.agendamentos a where a.id = new.id) then
    return new;
  end if;
  if new.status = 'confirmado'
     and public.reserva_de_fora(new.solicitante_id, new.veiculo_id)
     and not public.aprova_no_veiculo(new.veiculo_id) then
    new.status := 'pendente';
  end if;
  return new;
end $$;

drop trigger if exists agendamentos_guard_compartilhado on public.agendamentos;
create trigger agendamentos_guard_compartilhado
  before insert on public.agendamentos
  for each row execute function public.guard_agendamento_compartilhado();

-- ---------------------------------------------------------------------
-- 2) Permissões e responsáveis: só da própria secretaria
-- ---------------------------------------------------------------------
drop policy if exists "sel_permissoes_usuario" on public.permissoes_usuario;
create policy "sel_permissoes_usuario" on public.permissoes_usuario
  for select to authenticated using (
    public.eh_master()
    or public.tem_frota_geral()
    or profile_id = public.meu_profile_id()
    or secretaria_id = public.minha_secretaria()
    or public.pessoa_da_minha_secretaria(profile_id)
  );

drop policy if exists "sel_unidade_responsaveis" on public.unidade_responsaveis;
create policy "sel_unidade_responsaveis" on public.unidade_responsaveis
  for select to authenticated using (
    public.eh_master()
    or public.tem_frota_geral()
    or profile_id = public.meu_profile_id()
    or secretaria_id = public.minha_secretaria()
  );

-- ---------------------------------------------------------------------
-- 3) Excluir: o solicitante deixa de apagar a própria reserva (cancela).
--    Quem gere o veículo (0006) e quem tem "excluir reservas" (0023)
--    continuam pelas políticas deles.
-- ---------------------------------------------------------------------
drop policy if exists "del_agendamentos" on public.agendamentos;
create policy "del_agendamentos" on public.agendamentos
  for delete to authenticated
  using (public.eh_master());
