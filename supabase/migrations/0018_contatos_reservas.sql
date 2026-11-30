-- =====================================================================
-- FROTA PML — migration 0018: contatos de quem está nas reservas visíveis
-- =====================================================================
-- Problema: a agenda mostra reservas de veículos compartilhados com outras
-- secretarias (0013/0017), mas a RLS de `profiles` só libera pessoas da
-- MESMA secretaria. Resultado: o bloco aparece na agenda, mas no detalhe
-- "Solicitante", "Órgão" e "Motorista" ficam "—".
--
-- Solução: função que devolve só dados de contato (nome, cargo, telefone,
-- foto, secretaria/superintendência) de quem é solicitante, motorista ou
-- passageiro de uma reserva que o usuário JÁ enxerga. Não abre a tabela
-- `profiles` (CPF, MASP, e-mail, CNH seguem com a regra de antes).
--
-- É SECURITY DEFINER (precisa ler perfis de fora da secretaria), então a
-- visibilidade das reservas é repetida aqui. Manter em sincronia com as
-- políticas "sel_agendamentos" (0016) e "sel_veiculos" (0017).
--
-- Idempotente. Pré-requisito: 0016 e 0017 aplicadas.
-- =====================================================================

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
    where public.eh_master()
       or public.eh_portaria()
       or (
         v.secretaria_id = public.minha_secretaria()
         and (
           public.meu_perfil() = 'gestor'
           or v.superintendencia_id is null
           or v.superintendencia_id = public.minha_superintendencia()
         )
       )
       or (public.minha_secretaria() = any(v.secretarias_visiveis))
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
    select p ->> 'usuario_id'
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
