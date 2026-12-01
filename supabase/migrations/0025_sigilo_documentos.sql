-- =====================================================================
-- FROTA PML — migration 0025: CPF, MASP e número da CNH só para quem pode
-- =====================================================================
-- Antes: a view usuarios_visiveis mascarava CPF e MASP, mas a tabela
-- profiles continuava legível direto pela API para toda a secretaria
-- (RLS sel_profiles, 0016). Qualquer servidor logado conseguia pedir
-- /rest/v1/profiles?select=cpf,masp e ler os documentos dos colegas.
--
-- Agora:
-- 1) O papel authenticated não lê mais as colunas cpf, masp e
--    cnh_numero de profiles (privilégio por coluna). As demais seguem
--    como antes, com a mesma RLS. O anon não lê nada da tabela.
-- 2) A view usuarios_visiveis entrega esses campos por uma função
--    security definer: o valor real só para a própria pessoa e para quem
--    pode editar pessoas na unidade dela (pode('pessoas_editar'), que
--    inclui o Master e o responsável). Para os demais, vazio.
--
-- O servidor (login por CPF/MASP, ações de admin) usa a service role e
-- não é afetado. Gravar CPF/MASP pelo app continua igual (só a leitura
-- foi fechada).
--
-- ATENÇÃO para colunas novas em profiles: elas não entram sozinhas no
-- grant abaixo. Quem criar coluna nova precisa liberá-la com
-- "grant select (coluna) on public.profiles to authenticated".
--
-- Idempotente. Pré-requisito: 0023 aplicada.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Documento de uma pessoa, só para quem pode ver
-- ---------------------------------------------------------------------
create or replace function public.documento_visivel(p_id text, p_campo text)
returns text
language sql stable security definer set search_path = public as $$
  select case
    when p.auth_user_id = auth.uid()
      or public.pode('pessoas_editar', p.secretaria_id, p.superintendencia_id)
    then case p_campo
      when 'cpf' then p.cpf
      when 'masp' then p.masp
      when 'cnh_numero' then p.cnh_numero
    end
    else ''
  end
  from public.profiles p
  where p.id = p_id
$$;

revoke all on function public.documento_visivel(text, text) from public;
-- A view é consultada só por authenticated; o anon recebe vazio (sem login).
grant execute on function public.documento_visivel(text, text) to authenticated, anon;

-- ---------------------------------------------------------------------
-- 2) A view usa a função (mesmas colunas, na mesma ordem da 0023)
-- ---------------------------------------------------------------------
create or replace view public.usuarios_visiveis
with (security_invoker = true) as
select
  p.id,
  p.auth_user_id,
  p.nome,
  p.email,
  p.cargo,
  p.funcao_id,
  p.perfil,
  p.hierarquia,
  p.secretaria_id,
  p.superintendencia_id,
  p.telefone,
  p.cnh_categoria,
  public.documento_visivel(p.id, 'cnh_numero') as cnh_numero,
  p.cnh_validade,
  p.foto_url,
  p.criado_em,
  public.documento_visivel(p.id, 'cpf') as cpf,
  public.documento_visivel(p.id, 'masp') as masp,
  p.master,
  p.ativo
from public.profiles p;

grant select on public.usuarios_visiveis to authenticated;

-- ---------------------------------------------------------------------
-- 3) Fecha a leitura direta das colunas sensíveis
-- ---------------------------------------------------------------------
revoke select on public.profiles from anon, authenticated;
grant select (
  id, auth_user_id, nome, email, cargo, funcao_id, perfil, hierarquia,
  secretaria_id, superintendencia_id, telefone, cnh_categoria,
  cnh_validade, foto_url, criado_em, master, ativo
) on public.profiles to authenticated;
