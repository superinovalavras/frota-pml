-- =====================================================================
-- CGA — migration 0032: chaves de permissão com prefixo (Fase 1, parte 1b)
-- =====================================================================
-- Troca as chaves gravadas (veiculos_editar → frota.veiculos_editar…) em
-- permissoes_usuario e permissoes_historico, e o aplicar_pacote passa a
-- gravar a chave nova.
--
-- ORDEM: rodar SÓ DEPOIS que o código da parte 1b estiver no ar. O app
-- antigo compara as chaves antigas e deixaria de enxergar as permissões.
--
-- O banco continua aceitando a chave antiga (permissoes_catalogo.chave_legada
-- e chave_permissao()), então uma aba aberta com o app antigo não dá erro.
--
-- Idempotente. Pré-requisito: 0031 aplicada.
-- =====================================================================

-- 1) Se a mesma pessoa já tem a forma nova e a antiga, fica só a nova.
delete from public.permissoes_usuario v
 using public.permissoes_catalogo c, public.permissoes_usuario n
 where v.permissao = c.chave_legada
   and n.permissao = c.chave
   and n.profile_id = v.profile_id;

-- 2) Troca as chaves. UPDATE não dispara o histórico (só insert/delete).
update public.permissoes_usuario x
   set permissao = c.chave
  from public.permissoes_catalogo c
 where x.permissao = c.chave_legada;

update public.permissoes_historico h
   set permissao = c.chave
  from public.permissoes_catalogo c
 where h.permissao = c.chave_legada;

-- 3) Pacotes gravam a chave nova.
create or replace function public.aplicar_pacote(alvo text, pacote text)
returns int
language plpgsql security invoker set search_path = public as $$
declare
  v_chave text;
  v_n     int := 0;
begin
  if not exists (select 1 from public.pacotes where id = pacote) then
    raise exception 'Pacote desconhecido: %', pacote;
  end if;
  for v_chave in
    select pp.chave from public.pacote_permissoes pp where pp.pacote_id = pacote
  loop
    continue when exists (
      select 1 from public.permissoes_usuario x
       where x.profile_id = alvo
         and public.chave_permissao(x.permissao) = v_chave);
    continue when not public.pode_conceder(alvo, v_chave);
    insert into public.permissoes_usuario (profile_id, permissao, pacote_id)
    values (alvo, v_chave, pacote);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
