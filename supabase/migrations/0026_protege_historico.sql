-- =====================================================================
-- FROTA PML — migration 0026: protege o histórico de viagens
-- =====================================================================
-- Fecha quatro brechas achadas na revisão de 01/12/2026:
--
-- 1) Criar reserva já "em andamento" ou "concluída" (com km inventado).
--    Agora, fora do Master e das rotas do servidor, a reserva nasce só
--    "pendente" ou "confirmada", sem dados de saída/retorno.
--
-- 2) Mexer em viagem que já saiu. Depois de iniciada (em andamento) ou
--    concluída, só quem gere o veículo (ou tem "editar reservas" nele) e o
--    Master alteram km, horários, carro etc. O solicitante e o motorista
--    continuam fazendo:
--      • check-in  (confirmada → em andamento): status, checkin_em,
--                  km_saida, foto_saida_url, obs_saida;
--      • check-out (em andamento → concluída): status, checkout_em,
--                  km_retorno, foto_retorno_url, obs_retorno.
--    Antes de sair, ninguém (fora quem gere o veículo) preenche esses campos
--    à mão. Apagar: viagem concluída, só o Master; em andamento, só quem
--    gere o veículo ou tem "excluir reservas" nele.
--
-- 3) Trocar o carro da própria reserva por um de outra secretaria que a
--    pessoa não enxerga. Agora o carro novo tem de estar visível para quem
--    edita. E se o carro ou o horário mudar e quem edita não pode aprovar
--    reservas daquele carro, a reserva volta a "pendente".
--
-- 4) Pôr como motorista gente de qualquer secretaria. Agora o motorista é
--    da secretaria do solicitante ou da secretaria dona do carro (ou
--    nenhum). Quem tem a gestão da frota geral continua livre.
--
-- Master e contexto do servidor (auth.uid() nulo: rotas /api, cron, SQL
-- Editor) passam direto, como nos outros guardas (0009/0012/0023).
--
-- Idempotente. Pré-requisitos: 0023 aplicada.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Motorista permitido: nenhum, o próprio solicitante, alguém da secretaria
-- do solicitante ou da secretaria dona do carro. Security definer porque
-- quem reserva nem sempre enxerga o perfil do motorista; devolve só sim/não.
-- ---------------------------------------------------------------------
create or replace function public.motorista_permitido(
  p_motorista text,
  p_solicitante text,
  p_veiculo text
) returns boolean
language sql stable security definer set search_path = public as $$
  select p_motorista is null
    or p_motorista = p_solicitante
    or exists (
      select 1 from public.profiles m
      where m.id = p_motorista
        and (
          m.secretaria_id = (select s.secretaria_id from public.profiles s
                              where s.id = p_solicitante)
          or m.secretaria_id = (select v.secretaria_id from public.veiculos v
                                 where v.id = p_veiculo)
        )
    )
$$;
revoke all on function public.motorista_permitido(text, text, text) from public, anon;
grant execute on function public.motorista_permitido(text, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- Guarda do histórico. Roda com o papel de quem chamou (sem security
-- definer) para que "o carro está visível?" respeite a RLS de veiculos.
-- ---------------------------------------------------------------------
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

  -- Trocou carro ou horário e quem edita não aprova reservas desse carro:
  -- a reserva confirmada volta a pendente.
  if new.status = 'confirmado'
     and (new.veiculo_id is distinct from old.veiculo_id
          or date_trunc('second', new.inicio) is distinct from date_trunc('second', old.inicio)
          or date_trunc('second', new.fim)    is distinct from date_trunc('second', old.fim))
     and not public.gestor_do_veiculo(new.veiculo_id)
     and not public.pode_no_veiculo('reservas_aprovar', new.veiculo_id) then
    new.status := 'pendente';
  end if;

  return new;
end $$;

drop trigger if exists agendamentos_guard_historico on public.agendamentos;
create trigger agendamentos_guard_historico
  before insert or update or delete on public.agendamentos
  for each row execute function public.guard_agendamento_historico();

-- ---------------------------------------------------------------------
-- RLS: ao editar a própria reserva, o carro tem de estar visível (como no
-- insert). O resto da política fica como na 0003.
-- ---------------------------------------------------------------------
drop policy if exists "upd_agendamentos" on public.agendamentos;
create policy "upd_agendamentos" on public.agendamentos
  for update to authenticated
  using (public.eh_master() or solicitante_id = public.meu_profile_id())
  with check (
    (public.eh_master() or solicitante_id = public.meu_profile_id())
    and veiculo_id in (select id from public.veiculos)
  );
