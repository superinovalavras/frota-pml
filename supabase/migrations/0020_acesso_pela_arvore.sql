-- =====================================================================
-- FROTA PML — migration 0020: acesso pela árvore de unidades (fase 2)
-- =====================================================================
-- Princípio: cada secretaria manda no que é dela. Quem é RESPONSÁVEL por
-- uma unidade (tabela unidade_responsaveis, da 0019) gere essa unidade e
-- tudo abaixo — e nada de outra secretaria. A única exceção é a permissão
-- "Gestão da frota geral" (Transporte), que vale só para VEÍCULOS.
--
-- 1) Master vira uma marca própria (profiles.master), separada da função.
--    `profiles.perfil` continua existindo como cópia de leitura, mas agora
--    é SEMPRE recalculado: master → 'master'; senão, o nível da função.
--    Antes, trocar a função de um Master apagava o Master, e o botão Master
--    escrevia direto em `perfil`, que saía de sincronia.
--
-- 2) Permissões por pessoa (tabela permissoes_usuario). Por ora só existe
--    'frota_geral'; a aba de permissões (fase 3) usa a mesma tabela.
--    Só o Master concede/remove, por enquanto.
--
-- 3) "Gestor" deixa de vir da função e passa a vir da árvore:
--      • veículos: vê/cadastra/edita/exclui os da sua unidade e abaixo;
--      • reservas e manutenção desses veículos;
--      • resolve defeitos relatados desses veículos;
--      • vê CPF/MASP das pessoas da sua unidade e abaixo.
--    Servidor comum vê os veículos da própria unidade, das unidades ACIMA
--    dela (até a frota geral da secretaria) e os compartilhados com a
--    secretaria dele. Compartilhamento dá uso, nunca edição.
--
-- Antes de mudar as regras, quem hoje tem perfil 'gestor' e ainda não é
-- responsável vira responsável da própria secretaria (ninguém perde acesso).
--
-- Idempotente. Pré-requisitos: 0003..0019 aplicadas.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Master separado da função
-- ---------------------------------------------------------------------
alter table public.profiles
  add column if not exists master boolean not null default false;

-- Quem é Master hoje continua Master (marca explícita).
update public.profiles set master = true
 where perfil = 'master' and master = false;

-- perfil = master ? 'master' : nível da função. Roda em todo insert e em
-- updates de função, master ou do próprio perfil (impede escrita manual).
create or replace function public.sync_perfil_de_funcao()
returns trigger
language plpgsql
as $$
declare
  f_nivel text;
  f_hier  int;
begin
  select nivel_acesso, hierarquia
    into f_nivel, f_hier
    from public.funcoes
   where id = new.funcao_id;

  if f_hier is not null then
    new.hierarquia := f_hier;
  end if;

  if new.master then
    new.perfil := 'master';
  elsif f_nivel is not null then
    new.perfil := f_nivel;
  elsif new.perfil = 'master' then
    -- Função não encontrada e sem a marca: ninguém vira Master por escrita direta.
    new.perfil := 'servidor';
  end if;
  return new;
end
$$;

drop trigger if exists trg_profiles_sync_funcao on public.profiles;
create trigger trg_profiles_sync_funcao
  before insert or update of funcao_id, master, perfil on public.profiles
  for each row
  execute function public.sync_perfil_de_funcao();

-- Mudou o nível/hierarquia de uma função → recalcula quem a usa,
-- respeitando a marca de Master.
create or replace function public.sync_profiles_de_funcao()
returns trigger
language plpgsql
as $$
begin
  if new.hierarquia is not distinct from old.hierarquia
     and new.nivel_acesso is not distinct from old.nivel_acesso then
    return new;
  end if;

  update public.profiles
     set hierarquia = new.hierarquia,
         perfil     = case when master then 'master' else new.nivel_acesso end
   where funcao_id = new.id;

  return new;
end
$$;

-- Reconciliação: coloca todo mundo em dia com a regra nova.
update public.profiles p
   set perfil = case when p.master then 'master' else f.nivel_acesso end,
       hierarquia = f.hierarquia
  from public.funcoes f
 where p.funcao_id = f.id
   and (p.perfil is distinct from (case when p.master then 'master' else f.nivel_acesso end)
        or p.hierarquia is distinct from f.hierarquia);

-- Função com nível 'master' sem a marca (ex.: a função "Master"): a pessoa
-- é Master. Mantém a marca coerente com o perfil calculado.
update public.profiles set master = true
 where perfil = 'master' and master = false;

-- ---------------------------------------------------------------------
-- 2) Permissões por pessoa
-- ---------------------------------------------------------------------
create table if not exists public.permissoes_usuario (
  id            text primary key default public.novo_id(),
  profile_id    text not null references public.profiles(id) on delete cascade,
  permissao     text not null,
  concedida_por text references public.profiles(id) on delete set null,
  criado_em     timestamptz not null default now()
);

alter table public.permissoes_usuario
  drop constraint if exists permissoes_usuario_permissao_check;
alter table public.permissoes_usuario
  add constraint permissoes_usuario_permissao_check
  check (permissao in ('frota_geral'));

create unique index if not exists uq_permissoes_usuario
  on public.permissoes_usuario (profile_id, permissao);

create or replace function public.trg_permissoes_usuario()
returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null then
    new.concedida_por := public.meu_profile_id();
  end if;
  return new;
end $$;

drop trigger if exists permissoes_usuario_autor on public.permissoes_usuario;
create trigger permissoes_usuario_autor
  before insert on public.permissoes_usuario
  for each row execute function public.trg_permissoes_usuario();

alter table public.permissoes_usuario enable row level security;

drop policy if exists "sel_permissoes_usuario" on public.permissoes_usuario;
create policy "sel_permissoes_usuario" on public.permissoes_usuario
  for select to authenticated using (true);

drop policy if exists "ins_permissoes_usuario" on public.permissoes_usuario;
create policy "ins_permissoes_usuario" on public.permissoes_usuario
  for insert to authenticated with check (public.eh_master());

drop policy if exists "del_permissoes_usuario" on public.permissoes_usuario;
create policy "del_permissoes_usuario" on public.permissoes_usuario
  for delete to authenticated using (public.eh_master());

-- ---------------------------------------------------------------------
-- 3) Funções de acesso. As versões "_de(profile)" servem às rotas do
--    servidor (que usam a service key, sem auth.uid()); as sem sufixo são
--    para a RLS e valem para quem está logado.
-- ---------------------------------------------------------------------
create or replace function public.eh_master_de(pid text) returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce((select p.master from public.profiles p where p.id = pid), false) $$;

create or replace function public.eh_master() returns boolean
  language sql stable security definer set search_path = public as $$
  select public.eh_master_de(public.meu_profile_id()) $$;

create or replace function public.tem_frota_geral_de(pid text) returns boolean
  language sql stable security definer set search_path = public as $$
  select public.eh_master_de(pid) or exists (
    select 1 from public.permissoes_usuario x
    where x.profile_id = pid and x.permissao = 'frota_geral'
  ) $$;

create or replace function public.tem_frota_geral() returns boolean
  language sql stable security definer set search_path = public as $$
  select public.tem_frota_geral_de(public.meu_profile_id()) $$;

-- Esta pessoa gere a unidade (sec, sup)? sup nulo = a secretaria inteira.
create or replace function public.gere_unidade_de(pid text, sec text, sup text)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.eh_master_de(pid) or exists (
    select 1 from public.unidade_responsaveis r
    where r.profile_id = pid
      and r.secretaria_id = sec
      and (
        r.superintendencia_id is null
        or (sup is not null
            and r.superintendencia_id in (select public.subdivisao_e_acima(sup)))
      )
  )
$$;

create or replace function public.gere_unidade(sec text, sup text)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.gere_unidade_de(public.meu_profile_id(), sec, sup) $$;

-- Esta pessoa gere o veículo (frota geral, ou responsável pela unidade dele)?
create or replace function public.gere_veiculo_de(pid text, vid text)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.tem_frota_geral_de(pid) or exists (
    select 1 from public.veiculos v
    where v.id = vid
      and public.gere_unidade_de(pid, v.secretaria_id, v.superintendencia_id)
  )
$$;

-- Nome antigo, usado pelas políticas de reservas (0006) e pelo trigger de
-- status (0012): passa a seguir a árvore.
create or replace function public.gestor_do_veiculo(p_veiculo_id text)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.gere_veiculo_de(public.meu_profile_id(), p_veiculo_id) $$;

-- Esta pessoa é responsável por alguma unidade?
create or replace function public.eh_responsavel_de(pid text) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.unidade_responsaveis r where r.profile_id = pid) $$;

-- Quem está logado pode USAR (ver/reservar) um veículo com estes dados?
create or replace function public.veiculo_visivel(sec text, sup text, compartilhadas text[])
returns boolean
language sql stable security definer set search_path = public as $$
  select public.eh_master()
      or public.eh_portaria()
      or public.tem_frota_geral()
      or (public.minha_secretaria() = any(compartilhadas))
      or (
        sec = public.minha_secretaria()
        and (
          sup is null
          or sup in (select public.subdivisao_e_acima(public.minha_superintendencia()))
          or public.gere_unidade(sec, sup)
        )
      )
$$;

-- As versões "_de" não são para o navegador: só o servidor (service role).
revoke all on function public.eh_master_de(text) from public, anon, authenticated;
revoke all on function public.tem_frota_geral_de(text) from public, anon, authenticated;
revoke all on function public.gere_unidade_de(text, text, text) from public, anon, authenticated;
revoke all on function public.gere_veiculo_de(text, text) from public, anon, authenticated;
revoke all on function public.eh_responsavel_de(text) from public, anon, authenticated;
grant execute on function public.eh_master_de(text) to service_role;
grant execute on function public.tem_frota_geral_de(text) to service_role;
grant execute on function public.gere_unidade_de(text, text, text) to service_role;
grant execute on function public.gere_veiculo_de(text, text) to service_role;
grant execute on function public.eh_responsavel_de(text) to service_role;

-- ---------------------------------------------------------------------
-- 4) Ninguém perde acesso: gestores atuais viram responsáveis da secretaria
--    (repete o passo da 0019 para quem virou gestor depois dela).
-- ---------------------------------------------------------------------
insert into public.unidade_responsaveis (secretaria_id, superintendencia_id, profile_id)
select p.secretaria_id, null, p.id
from public.profiles p
where p.perfil = 'gestor'
on conflict do nothing;

-- ---------------------------------------------------------------------
-- 5) Veículos
-- ---------------------------------------------------------------------
drop policy if exists "sel_veiculos" on public.veiculos;
create policy "sel_veiculos" on public.veiculos
  for select to authenticated using (
    public.veiculo_visivel(secretaria_id, superintendencia_id, secretarias_visiveis)
  );

-- Escrita: frota geral, ou responsável pela unidade do veículo — antes E
-- depois da alteração (não dá para mover um carro para fora do seu galho).
drop policy if exists "wr_veiculos" on public.veiculos;
drop policy if exists "ins_veiculos" on public.veiculos;
create policy "ins_veiculos" on public.veiculos
  for insert to authenticated with check (
    public.tem_frota_geral() or public.gere_unidade(secretaria_id, superintendencia_id)
  );
drop policy if exists "upd_veiculos" on public.veiculos;
create policy "upd_veiculos" on public.veiculos
  for update to authenticated
  using (public.tem_frota_geral() or public.gere_unidade(secretaria_id, superintendencia_id))
  with check (public.tem_frota_geral() or public.gere_unidade(secretaria_id, superintendencia_id));
drop policy if exists "del_veiculos" on public.veiculos;
create policy "del_veiculos" on public.veiculos
  for delete to authenticated using (
    public.tem_frota_geral() or public.gere_unidade(secretaria_id, superintendencia_id)
  );

-- ---------------------------------------------------------------------
-- 6) Manutenção e defeitos relatados: quem gere o veículo
-- ---------------------------------------------------------------------
drop policy if exists "wr_manutencoes" on public.manutencoes;
create policy "wr_manutencoes" on public.manutencoes
  for all to authenticated
  using (public.gestor_do_veiculo(veiculo_id))
  with check (public.gestor_do_veiculo(veiculo_id));

drop policy if exists "upd_relatos" on public.relatos_veiculo;
create policy "upd_relatos" on public.relatos_veiculo
  for update to authenticated
  using (public.gestor_do_veiculo(veiculo_id))
  with check (public.gestor_do_veiculo(veiculo_id));

-- ---------------------------------------------------------------------
-- 7) Pessoas: CPF/MASP visíveis ao Master, à própria pessoa e a quem gere
--    a unidade dela. (Quais LINHAS cada um vê não muda: a própria secretaria.)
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
  p.cnh_numero,
  p.cnh_validade,
  p.foto_url,
  p.criado_em,
  case
    when p.auth_user_id = auth.uid()
      or public.gere_unidade(p.secretaria_id, p.superintendencia_id)
    then p.cpf else ''
  end as cpf,
  case
    when p.auth_user_id = auth.uid()
      or public.gere_unidade(p.secretaria_id, p.superintendencia_id)
    then p.masp else ''
  end as masp,
  p.master
from public.profiles p;

grant select on public.usuarios_visiveis to authenticated;

-- ---------------------------------------------------------------------
-- 8) Contatos das reservas (0018): mesma regra de veículos visíveis.
-- ---------------------------------------------------------------------
create or replace function public.contatos_reservas()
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
  hierarquia          integer
)
language sql stable security definer set search_path = public as $$
  with veiculos_visiveis as (
    select v.id
    from public.veiculos v
    where public.veiculo_visivel(v.secretaria_id, v.superintendencia_id, v.secretarias_visiveis)
  ),
  reservas_visiveis as (
    select a.solicitante_id, a.motorista_id, a.passageiros
    from public.agendamentos a
    where public.eh_master()
       or public.eh_portaria()
       or a.solicitante_id = public.meu_profile_id()
       or a.motorista_id = public.meu_profile_id()
       or a.veiculo_id in (select id from veiculos_visiveis)
  ),
  envolvidos as (
    select solicitante_id as pid from reservas_visiveis
    union
    select motorista_id from reservas_visiveis where motorista_id is not null
    union
    select p ->> 'usuario_id'
    from reservas_visiveis r, jsonb_array_elements(r.passageiros) p
    where p ->> 'tipo' = 'usuario'
  )
  select p.id, p.nome, p.cargo, p.telefone, p.foto_url,
         p.secretaria_id, p.superintendencia_id,
         p.funcao_id, p.perfil, p.hierarquia
  from public.profiles p
  where auth.uid() is not null
    and p.id in (select pid from envolvidos);
$$;

revoke all on function public.contatos_reservas() from public, anon;
grant execute on function public.contatos_reservas() to authenticated;
