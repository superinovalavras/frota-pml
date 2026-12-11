-- =====================================================================
-- CGA — migration 0039: regra "só ativos" nas tabelas criadas depois da 0028
-- =====================================================================
-- A 0028 pôs em toda tabela a política restritiva "so_ativos" (pessoa
-- desativada para de ler e gravar na hora). As tabelas criadas depois
-- (núcleo da CGA, Ponto, Consultas, módulos por unidade, Sprint) ficaram
-- sem ela: uma página aberta por alguém desativado seguia lendo e gravando
-- batidas de ponto e tarefas até a chave vencer.
--
-- Esta migration roda de novo o bloco da 0028 para todas as tabelas com
-- RLS. Idempotente: pode rodar outra vez sempre que entrar tabela nova.
-- Pré-requisito: 0028 aplicada (função public.estou_ativo()).
-- =====================================================================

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
