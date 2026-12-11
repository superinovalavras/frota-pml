-- =====================================================================
-- CGA — migration 0040: TRUNCATE, REFERENCES e TRIGGER fora do alcance do app
-- =====================================================================
-- As tabelas criadas a partir da 0031 herdaram o GRANT ALL padrão do
-- Supabase para anon e authenticated. TRUNCATE ignora a RLS. Pelo REST não
-- há como chamá-lo, mas fica fechado para o caso de surgir outro caminho.
-- Idempotente; pode rodar de novo quando entrar tabela nova.
-- =====================================================================

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public'
  loop
    execute format(
      'revoke truncate, references, trigger on public.%I from anon, authenticated', t);
  end loop;
end $$;
