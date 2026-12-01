-- =====================================================================
-- FROTA PML — migration 0028: pessoa desativada perde o acesso na hora
-- =====================================================================
-- Desativar alguém (0023) bloqueia o login no Auth. Isso já derruba as
-- telas e as rotas do servidor, mas a página que a pessoa deixou aberta
-- continuava lendo e gravando no banco com a chave que já tinha, até ela
-- vencer (cerca de 1 hora).
--
-- Agora toda tabela do sistema tem uma regra a mais (política RESTRITIVA,
-- que se soma às outras): só passa quem tem o perfil ativo. Desativou,
-- a página aberta para de ver e de gravar dados no mesmo instante.
--
-- Quem não está logado (anon) não muda. As rotas do servidor (service
-- role) também não.
--
-- Atenção para tabela nova no schema public: rodar de novo o bloco 2
-- (ou esta migration inteira) para ela ganhar a regra.
--
-- Idempotente. Pré-requisito: 0023 aplicada.
-- =====================================================================

-- 1) Quem está logado tem o perfil ativo?
create or replace function public.estou_ativo() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select p.ativo from public.profiles p
      where p.auth_user_id = auth.uid() limit 1),
    false)
$$;
revoke all on function public.estou_ativo() from public, anon;
grant execute on function public.estou_ativo() to authenticated;

-- 2) A regra "só ativos" em todas as tabelas com RLS do schema public.
--    O "(select ...)" faz o Postgres calcular uma vez por consulta, não por
--    linha.
do $$
declare t text;
begin
  for t in
    select tablename from pg_tables
     where schemaname = 'public' and rowsecurity
  loop
    execute format('drop policy if exists "so_ativos" on public.%I', t);
    execute format(
      'create policy "so_ativos" on public.%I as restrictive for all '
      'to authenticated using ((select public.estou_ativo())) '
      'with check ((select public.estou_ativo()))', t);
  end loop;
end $$;
