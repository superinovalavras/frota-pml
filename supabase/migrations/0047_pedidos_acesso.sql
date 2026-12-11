-- =====================================================================
-- CGA — migration 0047: pedidos de acesso (a pessoa cria a própria conta)
-- =====================================================================
-- A página pública /criar-conta cria a conta de login com a senha que a
-- pessoa escolheu, mas BLOQUEADA (ban no Supabase Auth: nem consegue
-- entrar) e sem perfil. Cada conta assim vira um pedido nesta tabela, que
-- aparece na Equipe para quem cadastra pessoas na secretaria pedida.
--   - Liberar: quem libera escolhe secretaria e função no formulário de
--     sempre; o servidor liga a conta ao perfil, desbloqueia e apaga o pedido.
--   - Recusar: o servidor apaga a conta de login (o pedido vai junto).
--
-- A tabela fica fechada (RLS sem políticas, sem grant): só o servidor,
-- com a chave de serviço, lê e grava.
-- Idempotente.
-- =====================================================================

create table if not exists public.pedidos_acesso (
  id                   uuid primary key default gen_random_uuid(),
  auth_user_id         uuid not null unique references auth.users(id) on delete cascade,
  nome                 text not null,
  email                text not null unique,
  cpf                  text not null,     -- só dígitos
  masp                 text not null,
  cargo                text not null,
  telefone             text,
  secretaria_id        text references public.secretarias(id) on delete set null,
  superintendencia_id  text references public.superintendencias(id) on delete set null,
  mensagem             text,              -- setor, opcional
  criado_em            timestamptz not null default now()
);

alter table public.pedidos_acesso enable row level security;
revoke all on public.pedidos_acesso from public, anon, authenticated;
grant all on public.pedidos_acesso to service_role;
