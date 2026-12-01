-- =====================================================================
-- FROTA PML — migration 0022: chave dos passageiros no SQL
-- =====================================================================
-- O app grava cada passageiro como { "tipo": "usuario", "usuarioId": "..." }
-- (camelCase), mas as funções SQL liam a chave 'usuario_id' — que não
-- existe nos dados reais. Efeito:
--   • contatos_reservas (0018/0020): o nome de passageiro de outra
--     secretaria não aparecia no detalhe da reserva;
--   • reserva_da_minha_equipe (0021): viagem em que alguém da equipe é só
--     PASSAGEIRO ficava fora de "Uso pela sua equipe".
-- Agora as duas aceitam as duas grafias. Achado no banco local de testes.
--
-- Idempotente. Pré-requisitos: 0020 e 0021 aplicadas.
-- =====================================================================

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
          select coalesce(x ->> 'usuarioId', x ->> 'usuario_id')
          from jsonb_array_elements(coalesce(p_passageiros, '[]'::jsonb)) x
          where x ->> 'tipo' = 'usuario'
        )
      )
      and public.gere_unidade(p.secretaria_id, p.superintendencia_id)
  )
$$;

create or replace function public.contatos_reservas()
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
  hierarquia          integer
)
language sql stable security definer set search_path = public as $$
  with veiculos_visiveis as (
    select v.id
    from public.veiculos v
    where public.veiculo_visivel(v.secretaria_id, v.superintendencia_id, v.secretarias_visiveis)
  ),
  reservas_visiveis as (
    select a.solicitante_id, a.motorista_id, a.passageiros
    from public.agendamentos a
    where public.eh_master()
       or public.eh_portaria()
       or a.solicitante_id = public.meu_profile_id()
       or a.motorista_id = public.meu_profile_id()
       or a.veiculo_id in (select id from veiculos_visiveis)
  ),
  envolvidos as (
    select solicitante_id as pid from reservas_visiveis
    union
    select motorista_id from reservas_visiveis where motorista_id is not null
    union
    select coalesce(p ->> 'usuarioId', p ->> 'usuario_id')
    from reservas_visiveis r, jsonb_array_elements(r.passageiros) p
    where p ->> 'tipo' = 'usuario'
  )
  select p.id, p.nome, p.cargo, p.telefone, p.foto_url,
         p.secretaria_id, p.superintendencia_id,
         p.funcao_id, p.perfil, p.hierarquia
  from public.profiles p
  where auth.uid() is not null
    and p.id in (select pid from envolvidos);
$$;

revoke all on function public.contatos_reservas() from public, anon;
grant execute on function public.contatos_reservas() to authenticated;
