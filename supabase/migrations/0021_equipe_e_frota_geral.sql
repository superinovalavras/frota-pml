-- =====================================================================
-- FROTA PML — migration 0021: relatórios da equipe e motoristas da frota
-- geral (fase 2b)
-- =====================================================================
-- 1) Reservas: o responsável por uma unidade passa a LER as viagens das
--    pessoas do seu galho (solicitante, motorista ou passageiro), mesmo em
--    carro de outra unidade/secretaria que ele não enxerga. Serve à visão
--    "Uso pela minha equipe" dos Relatórios. Só leitura: editar, aprovar e
--    cancelar continuam com quem gere o VEÍCULO (0006/0020).
--
--    Antes, o gestor só via reservas de veículos visíveis para ele (ou as
--    em que ele mesmo era solicitante/motorista). Viagem de alguém da equipe
--    num carro de outra secretaria que não está compartilhado com a dele
--    (ex.: reserva feita pela frota geral, ou compartilhamento desfeito
--    depois) ficava de fora.
--
-- 2) Motoristas para a frota geral: quem tem "Gestão da frota geral" vê os
--    motoristas de todas as secretarias, só com dados de contato e da CNH
--    (sem CPF, MASP nem e-mail). Não abre a tabela profiles para ela: é uma
--    função à parte, como contatos_reservas (0018).
--
-- Idempotente. Pré-requisitos: 0016, 0018, 0019 e 0020 aplicadas.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Reservas da equipe
-- ---------------------------------------------------------------------
-- Alguém do galho de quem está logado participa desta reserva?
create or replace function public.reserva_da_minha_equipe(
  p_solicitante text,
  p_motorista text,
  p_passageiros jsonb
) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.profiles p
    where (
        p.id = p_solicitante
        or p.id = p_motorista
        or p.id in (
          select x ->> 'usuario_id'
          from jsonb_array_elements(coalesce(p_passageiros, '[]'::jsonb)) x
          where x ->> 'tipo' = 'usuario'
        )
      )
      and public.gere_unidade(p.secretaria_id, p.superintendencia_id)
  )
$$;

revoke all on function public.reserva_da_minha_equipe(text, text, jsonb) from public, anon;
grant execute on function public.reserva_da_minha_equipe(text, text, jsonb) to authenticated;

-- eh_responsavel_de é só do servidor (0020); a política acima roda como o
-- usuário logado, então ele precisa poder chamar a versão "minha".
create or replace function public.sou_responsavel() returns boolean
  language sql stable security definer set search_path = public as $$
  select public.eh_responsavel_de(public.meu_profile_id()) $$;
grant execute on function public.sou_responsavel() to authenticated;

drop policy if exists "sel_agendamentos" on public.agendamentos;
create policy "sel_agendamentos" on public.agendamentos
  for select to authenticated using (
    public.eh_master()
    or public.eh_portaria()
    or solicitante_id = public.meu_profile_id()
    or motorista_id = public.meu_profile_id()
    or veiculo_id in (select id from public.veiculos)
    or (
      public.sou_responsavel()
      and public.reserva_da_minha_equipe(solicitante_id, motorista_id, passageiros)
    )
  );

-- ---------------------------------------------------------------------
-- 2) Motoristas de todas as secretarias para a frota geral
-- ---------------------------------------------------------------------
create or replace function public.motoristas_frota_geral()
returns table (
  id                  text,
  nome                text,
  cargo               text,
  telefone            text,
  foto_url            text,
  secretaria_id       text,
  superintendencia_id text,
  funcao_id           text,
  perfil              text,
  hierarquia          integer,
  cnh_categoria       text,
  cnh_validade        date
)
language sql stable security definer set search_path = public as $$
  select p.id, p.nome, p.cargo, p.telefone, p.foto_url,
         p.secretaria_id, p.superintendencia_id,
         p.funcao_id, p.perfil, p.hierarquia,
         p.cnh_categoria, p.cnh_validade
  from public.profiles p
  left join public.funcoes f on f.id = p.funcao_id
  where public.tem_frota_geral()
    and (coalesce(f.eh_motorista, false) or p.cnh_categoria is not null)
$$;

revoke all on function public.motoristas_frota_geral() from public, anon;
grant execute on function public.motoristas_frota_geral() to authenticated;
