-- =====================================================================
-- FROTA PML — migration 0030: sem aprovação de reservas
-- =====================================================================
-- Decisão do Ramon (01/12/2026): no Frota ninguém aprova reserva. Quem
-- enxerga o carro reserva e a reserva já nasce confirmada. Desfaz:
--   • a espera pela secretaria dona no carro compartilhado (0029);
--   • a volta para "pendente" quando o solicitante troca carro ou horário
--     (0026).
-- O resto da 0026/0027/0029 continua (histórico protegido, trava depois do
-- horário, excluir só quem gere, cancelar com motivo, permissões por
-- secretaria). Reservas pendentes antigas continuam podendo ser
-- confirmadas pelo próprio solicitante, pelo motorista ou por quem gere.
--
-- Idempotente. Pré-requisitos: 0026 e 0029 aplicadas.
-- =====================================================================

-- 1) Sem a espera no carro compartilhado
drop trigger if exists agendamentos_guard_compartilhado on public.agendamentos;
drop function if exists public.guard_agendamento_compartilhado();

-- Confirmar volta a ser como na 0023: quem gere o veículo, quem tem
-- "aprovar reservas", o solicitante ou o motorista.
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

drop function if exists public.aprova_no_veiculo(text);
drop function if exists public.reserva_de_fora(text, text);

-- 2) Guarda do histórico (0026) sem a volta para "pendente"
create or replace function public.guard_agendamento_historico()
returns trigger
language plpgsql set search_path = public as $$
declare
  colunas_saida   text[] := array['checkin_em','km_saida','foto_saida_url','obs_saida'];
  colunas_retorno text[] := array['checkout_em','km_retorno','foto_retorno_url','obs_retorno'];
  livres  text[];
  gere    boolean;
  j_old   jsonb;
  j_new   jsonb;
begin
  if auth.uid() is null or public.eh_master() then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  -- ---------------- APAGAR ----------------
  if tg_op = 'DELETE' then
    if old.status = 'concluido' then
      raise exception 'Viagem concluída faz parte do histórico e não pode ser apagada.'
        using errcode = '42501';
    end if;
    if old.status = 'em_andamento'
       and not public.gestor_do_veiculo(old.veiculo_id)
       and not public.pode_no_veiculo('reservas_excluir', old.veiculo_id) then
      raise exception 'Viagem em andamento só pode ser apagada por quem gere o veículo.'
        using errcode = '42501';
    end if;
    return old;
  end if;

  -- ---------------- CRIAR ----------------
  if tg_op = 'INSERT' then
    -- O app salva com upsert (insert ... on conflict do update), e o
    -- Postgres roda o gatilho de INSERT antes de achar o conflito. Se a
    -- reserva já existe, não é uma reserva nova: quem confere é o ramo de
    -- ALTERAR abaixo, que roda em seguida no update do conflito.
    if exists (select 1 from public.agendamentos a where a.id = new.id) then
      return new;
    end if;
    if new.status not in ('pendente', 'confirmado') then
      raise exception 'A reserva só pode ser criada como pendente ou confirmada.'
        using errcode = '42501';
    end if;
    if new.checkin_em is not null or new.km_saida is not null
       or new.foto_saida_url is not null or new.obs_saida is not null
       or new.checkout_em is not null or new.km_retorno is not null
       or new.foto_retorno_url is not null or new.obs_retorno is not null then
      raise exception 'Dados de saída e retorno só entram no check-in e no check-out.'
        using errcode = '42501';
    end if;
    if not public.tem_frota_geral()
       and not public.motorista_permitido(new.motorista_id, new.solicitante_id, new.veiculo_id) then
      raise exception 'O motorista tem de ser da secretaria do solicitante ou da secretaria dona do veículo.'
        using errcode = '42501';
    end if;
    return new;
  end if;

  -- ---------------- ALTERAR ----------------
  gere := public.gestor_do_veiculo(old.veiculo_id)
          or public.pode_no_veiculo('reservas_editar', old.veiculo_id);

  if not gere then
    -- O que cada passo deixa mudar. Fora da lista, tudo tem de ficar igual.
    -- (criado_em fica de fora da comparação; inicio/fim comparados no
    -- segundo, porque a tela devolve sem milissegundos.)
    if old.status in ('pendente', 'confirmado') and new.status = 'em_andamento' then
      livres := array['status'] || colunas_saida;            -- check-in
    elsif old.status in ('pendente', 'confirmado') then
      livres := null;                                         -- edição antes de sair
    elsif old.status = 'em_andamento' and new.status in ('em_andamento', 'concluido') then
      livres := array['status'] || colunas_retorno;          -- check-out
    elsif old.status in ('em_andamento', 'concluido') then
      livres := array[]::text[];                              -- nada muda
    else
      livres := null;
    end if;

    if livres is not null then
      j_old := (to_jsonb(old) - livres - 'criado_em')
               || jsonb_build_object('inicio', date_trunc('second', old.inicio),
                                     'fim',    date_trunc('second', old.fim));
      j_new := (to_jsonb(new) - livres - 'criado_em')
               || jsonb_build_object('inicio', date_trunc('second', new.inicio),
                                     'fim',    date_trunc('second', new.fim));
      if j_new is distinct from j_old then
        if old.status in ('em_andamento', 'concluido') then
          raise exception 'Depois que a viagem sai, só quem gere o veículo altera os dados; o solicitante e o motorista só registram a devolução.'
            using errcode = '42501';
        end if;
        raise exception 'No check-in só entram os dados da saída.'
          using errcode = '42501';
      end if;
    elsif old.status in ('pendente', 'confirmado') then
      -- Edição antes de sair: os campos de saída/retorno não se preenchem à mão.
      if (to_jsonb(new) -> 'checkin_em')       is distinct from (to_jsonb(old) -> 'checkin_em')
         or new.km_saida         is distinct from old.km_saida
         or new.foto_saida_url   is distinct from old.foto_saida_url
         or new.obs_saida        is distinct from old.obs_saida
         or new.checkout_em      is distinct from old.checkout_em
         or new.km_retorno       is distinct from old.km_retorno
         or new.foto_retorno_url is distinct from old.foto_retorno_url
         or new.obs_retorno      is distinct from old.obs_retorno then
        raise exception 'Dados de saída e retorno só entram no check-in e no check-out.'
          using errcode = '42501';
      end if;
    end if;
  end if;

  -- Carro novo tem de estar visível para quem edita (RLS de veiculos).
  if new.veiculo_id is distinct from old.veiculo_id
     and not exists (select 1 from public.veiculos v where v.id = new.veiculo_id) then
    raise exception 'Veículo não encontrado ou fora do seu acesso.'
      using errcode = '42501';
  end if;

  -- Motorista: só confere quando motorista, solicitante ou carro mudam.
  if (new.motorista_id   is distinct from old.motorista_id
      or new.solicitante_id is distinct from old.solicitante_id
      or new.veiculo_id     is distinct from old.veiculo_id)
     and not public.tem_frota_geral()
     and not public.motorista_permitido(new.motorista_id, new.solicitante_id, new.veiculo_id) then
    raise exception 'O motorista tem de ser da secretaria do solicitante ou da secretaria dona do veículo.'
      using errcode = '42501';
  end if;

  return new;
end $$;
