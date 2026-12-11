-- =====================================================================
-- CGA — migration 0044: busca de pessoas da sprint também pelo e-mail
-- =====================================================================
-- Decisão de 12/12/2026: quem cria a sprint escolhe quem entra, de qualquer
-- secretaria, procurando pelo nome, pelo MASP ou pelo e-mail. O resultado
-- mostra nome, foto, cargo e setor; MASP e e-mail só servem para achar a
-- pessoa (precisam ser digitados inteiros) e não voltam na resposta.
-- O atalho "só a minha unidade" continua aceito, mas o app não usa mais.
-- Idempotente.
-- =====================================================================

create or replace function public.sprint_buscar_pessoas(termo text, so_minha_unidade boolean default false)
returns table (id text, nome text, cargo text, foto_url text, unidade text)
language sql stable security definer set search_path = public as $$
  with eu as (select p.* from public.profiles p where p.id = public.meu_profile_id())
  select p.id, p.nome, nullif(p.cargo, ''), p.foto_url, coalesce(u.sigla, sec.sigla)
  from public.profiles p
  cross join eu
  left join public.secretarias sec on sec.id = p.secretaria_id
  left join public.superintendencias u on u.id = p.superintendencia_id
  where p.ativo
    and (public.sprint_posso_criar()
         or exists (select 1 from public.sprint_participantes x
                    where x.profile_id = eu.id and x.gestor))
    and case
      when so_minha_unidade then
        p.secretaria_id = eu.secretaria_id
        and p.superintendencia_id is not distinct from eu.superintendencia_id
      else length(trim(coalesce(termo, ''))) >= 2 and (
        public.sem_acento(lower(p.nome)) like '%' || public.sem_acento(lower(trim(termo))) || '%'
        or (p.masp <> '' and p.masp = trim(termo))
        or (position('@' in termo) > 0 and lower(p.email) = lower(trim(termo))))
    end
  order by p.nome
  limit 30
$$;

revoke all on function public.sprint_buscar_pessoas(text, boolean) from public, anon;
grant execute on function public.sprint_buscar_pessoas(text, boolean) to authenticated, service_role;
