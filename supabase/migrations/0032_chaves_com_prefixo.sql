-- =====================================================================
-- CGA — migration 0032: chaves de permissão com prefixo (Fase 1, parte 1b)
-- =====================================================================
-- Troca as chaves gravadas (veiculos_editar → frota.veiculos_editar…) em
-- permissoes_usuario e permissoes_historico.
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
