-- =====================================================================
-- FROTA PML — migration 0024: Equipe de todas as secretarias para a
-- frota geral (só consulta)
-- =====================================================================
-- Quem tem "Gestão da frota geral" (o Transporte) passa a ver, na Equipe,
-- as pessoas de TODAS as secretarias, agrupadas por unidade. Só consulta:
-- nome, cargo, função, unidade, telefone, foto e CNH (categoria e
-- validade). Sem CPF, MASP, e-mail nem número da CNH.
--
-- Não abre a tabela profiles para a frota geral: é uma função à parte, no
-- molde de motoristas_frota_geral (0021). Para os demais devolve vazio.
--
-- Idempotente. Pré-requisitos: 0021 e 0023 aplicadas.
-- =====================================================================

create or replace function public.pessoas_frota_geral()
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
  cnh_validade        date,
  ativo               boolean
)
language sql stable security definer set search_path = public as $$
  select p.id, p.nome, p.cargo, p.telefone, p.foto_url,
         p.secretaria_id, p.superintendencia_id,
         p.funcao_id, p.perfil, p.hierarquia,
         p.cnh_categoria, p.cnh_validade, p.ativo
  from public.profiles p
  where public.tem_frota_geral()
$$;

revoke all on function public.pessoas_frota_geral() from public, anon;
grant execute on function public.pessoas_frota_geral() to authenticated;
