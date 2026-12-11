-- =====================================================================
-- CGA — migration 0043: trava de login depois de 5 senhas erradas
-- =====================================================================
-- O login roda no servidor (server action), então o limite por IP do
-- Supabase enxerga o IP da Vercel, não o da pessoa. A trava é por conta:
-- 5 senhas erradas seguidas bloqueiam a conta por 15 minutos. Acertar a
-- senha zera a contagem.
--
-- A tabela fica fechada (RLS sem políticas, sem grant): só o servidor,
-- com a chave de serviço, lê e grava, pelas duas funções abaixo.
-- Idempotente.
-- =====================================================================

create table if not exists public.login_tentativas (
  chave text primary key,            -- e-mail da conta (ou o identificador digitado, se não existe)
  erros int not null default 0,
  bloqueado_ate timestamptz,
  atualizado_em timestamptz not null default now()
);
alter table public.login_tentativas enable row level security;
revoke all on public.login_tentativas from public, anon, authenticated;

-- Devolve até quando a conta está bloqueada (null = pode tentar).
create or replace function public.login_bloqueado_ate(p_chave text)
returns timestamptz language sql security definer set search_path = public as $$
  select bloqueado_ate from public.login_tentativas
   where chave = lower(p_chave) and bloqueado_ate > now();
$$;

-- Conta uma senha errada. Na 5ª seguida bloqueia por 15 minutos e zera a
-- contagem. Erros com mais de 15 minutos de intervalo recomeçam do zero.
create or replace function public.login_registrar_erro(p_chave text)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare r public.login_tentativas;
begin
  insert into public.login_tentativas as t (chave, erros, atualizado_em)
       values (lower(p_chave), 1, now())
  on conflict (chave) do update
     set erros = case when t.atualizado_em < now() - interval '15 minutes'
                      then 1 else t.erros + 1 end,
         atualizado_em = now()
  returning * into r;
  if r.erros >= 5 then
    update public.login_tentativas
       set erros = 0, bloqueado_ate = now() + interval '15 minutes'
     where chave = r.chave
    returning bloqueado_ate into r.bloqueado_ate;
    return r.bloqueado_ate;
  end if;
  return null;
end $$;

-- Senha certa: apaga a contagem.
create or replace function public.login_zerar(p_chave text)
returns void language sql security definer set search_path = public as $$
  delete from public.login_tentativas where chave = lower(p_chave);
$$;

revoke all on function public.login_bloqueado_ate(text) from public, anon, authenticated;
revoke all on function public.login_registrar_erro(text) from public, anon, authenticated;
revoke all on function public.login_zerar(text) from public, anon, authenticated;
grant execute on function public.login_bloqueado_ate(text) to service_role;
grant execute on function public.login_registrar_erro(text) to service_role;
grant execute on function public.login_zerar(text) to service_role;
