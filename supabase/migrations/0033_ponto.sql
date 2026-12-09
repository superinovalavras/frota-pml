-- =====================================================================
-- CGA — migration 0033: módulo Ponto (etapa P1)
-- =====================================================================
-- Ver docs/modulos/ponto.md. Não muda nada para quem usa a frota:
--
--   • modulos             : entra o módulo "ponto", DESLIGADO
--                           (disponivel = false até o piloto).
--   • permissoes_catalogo : ponto.configurar, ponto.aprovar, ponto.relatorios.
--   • pacotes             : "Gestor de ponto" (as três).
--   • ponto_batidas       : batidas (entrada, intervalo, volta, saída). A hora
--                           é sempre now() do banco. Ninguém grava direto:
--                           só pelas funções abaixo.
--   • bater_ponto(tipo, origem)  : registra uma batida, conferindo a sequência.
--   • desfazer_batida()          : desfaz a última batida da pessoa, até 1 min.
--   • ponto_meu_dia()            : estado de hoje (módulo ligado, hora do
--                                  servidor e batidas), numa chamada só.
--
-- Por que tabelas "ponto_*" em public e não um schema "ponto": a API do
-- Supabase (PostgREST) só enxerga os schemas expostos, e hoje é só public.
-- Um schema novo exigiria mudar a configuração da API em produção, à mão, e
-- conceder acesso ao schema; com o prefixo fica igual ao núcleo e nada muda
-- fora desta migration.
--
-- Idempotente. Pré-requisitos: 0001..0032 aplicadas.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Catálogo: módulo, permissões e pacote
-- ---------------------------------------------------------------------
insert into public.modulos (id, nome, descricao, icone, ordem, disponivel) values
  ('ponto', 'Ponto', 'Controle interno de horário das equipes.', 'clock', 5, false)
on conflict (id) do update set
  nome = excluded.nome, descricao = excluded.descricao, icone = excluded.icone,
  ordem = excluded.ordem;
-- "disponivel" não é sobrescrito (o piloto liga e rodar de novo não desliga).

insert into public.permissoes_catalogo
  (chave, modulo_id, area, rotulo, descricao, chave_legada, ordem, so_master) values
  ('ponto.configurar', 'ponto', 'ponto', 'Configurar o ponto',
     'Define jornada, tolerância, dispensas e banco de horas da unidade.', null, 70, false),
  ('ponto.aprovar',    'ponto', 'ponto', 'Cuidar do ponto da equipe',
     'Vê o ponto da equipe, corrige e inclui batidas, resolve pendências e aprova horas extras.', null, 71, false),
  ('ponto.relatorios', 'ponto', 'ponto', 'Ver relatórios de ponto',
     'Vê o ponto e os relatórios de horas da equipe da unidade.', null, 72, false)
on conflict (chave) do update set
  modulo_id = excluded.modulo_id, area = excluded.area, rotulo = excluded.rotulo,
  descricao = excluded.descricao, chave_legada = excluded.chave_legada,
  ordem = excluded.ordem, so_master = excluded.so_master;

insert into public.pacotes (id, nome, descricao, ordem) values
  ('gestor_ponto', 'Gestor de ponto',
   'Configura o ponto da unidade, cuida das batidas da equipe e vê os relatórios.', 6)
on conflict (id) do update set
  nome = excluded.nome, descricao = excluded.descricao, ordem = excluded.ordem;

delete from public.pacote_permissoes where pacote_id = 'gestor_ponto';
insert into public.pacote_permissoes (pacote_id, chave) values
  ('gestor_ponto', 'ponto.configurar'),
  ('gestor_ponto', 'ponto.aprovar'),
  ('gestor_ponto', 'ponto.relatorios');

-- ---------------------------------------------------------------------
-- 2) Batidas
-- ---------------------------------------------------------------------
create table if not exists public.ponto_batidas (
  id                  bigint generated always as identity primary key,
  profile_id          text not null references public.profiles(id) on delete cascade,
  -- Lotação da pessoa na hora da batida (quem gere a unidade vê).
  secretaria_id       text not null references public.secretarias(id),
  superintendencia_id text references public.superintendencias(id) on delete set null,
  tipo                text not null,
  hora                timestamptz not null default now(),
  -- Dia de trabalho, no fuso de Lavras.
  dia                 date not null,
  origem              text not null default 'computador',
  desfeita_em         timestamptz,
  -- Lançada pelo gestor (P2): quem incluiu e por quê.
  incluida_por        text references public.profiles(id) on delete set null,
  motivo              text,
  criada_em           timestamptz not null default now()
);

alter table public.ponto_batidas drop constraint if exists ponto_batidas_tipo_check;
alter table public.ponto_batidas add constraint ponto_batidas_tipo_check
  check (tipo in ('entrada', 'intervalo_inicio', 'intervalo_fim', 'saida'));
alter table public.ponto_batidas drop constraint if exists ponto_batidas_origem_check;
alter table public.ponto_batidas add constraint ponto_batidas_origem_check
  check (origem in ('celular', 'computador', 'gestor'));

create index if not exists idx_ponto_batidas_pessoa_dia
  on public.ponto_batidas (profile_id, dia, hora);
create index if not exists idx_ponto_batidas_unidade_dia
  on public.ponto_batidas (secretaria_id, dia);

-- Leitura: a pessoa vê o próprio ponto; quem cuida do ponto ou dos
-- relatórios da unidade (responsável, Master ou permissão) vê a equipe.
alter table public.ponto_batidas enable row level security;
drop policy if exists "sel_ponto_batidas" on public.ponto_batidas;
create policy "sel_ponto_batidas" on public.ponto_batidas
  for select to authenticated using (
    profile_id = public.meu_profile_id()
    or public.pode('ponto.aprovar', secretaria_id, superintendencia_id)
    or public.pode('ponto.relatorios', secretaria_id, superintendencia_id)
  );
-- Sem política de escrita: gravar só pelas funções (a hora é do banco).
revoke insert, update, delete on public.ponto_batidas from anon, authenticated;
revoke all on public.ponto_batidas from anon;
grant select on public.ponto_batidas to authenticated;

-- ---------------------------------------------------------------------
-- 3) Funções
-- ---------------------------------------------------------------------

-- Dia de trabalho de agora (fuso de Lavras).
create or replace function public.ponto_hoje()
returns date
language sql stable set search_path = public as $$
  select (now() at time zone 'America/Sao_Paulo')::date
$$;

-- O Ponto vale para esta pessoa? (módulo pronto e ligado na secretaria dela)
create or replace function public.ponto_ligado_de(pid text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.profiles p
    join public.modulos m on m.id = 'ponto' and m.disponivel
    where p.id = pid
      and p.ativo
      and public.modulo_ligado(p.secretaria_id, 'ponto')
  )
$$;
revoke all on function public.ponto_ligado_de(text) from public, anon, authenticated;
grant execute on function public.ponto_ligado_de(text) to service_role;

-- Registra uma batida da pessoa logada. A sequência do dia é:
--   entrada → (intervalo_inicio → intervalo_fim)* → saida → (entrada…)
create or replace function public.bater_ponto(tipo text, origem text default 'computador')
returns public.ponto_batidas
language plpgsql volatile security definer set search_path = public as $$
declare
  v_eu     text := public.meu_profile_id();
  v_dia    date := public.ponto_hoje();
  v_ultimo text;
  v_ok     boolean;
  v_nova   public.ponto_batidas;
begin
  if v_eu is null then
    raise exception 'Entre no sistema para bater o ponto.' using errcode = '42501';
  end if;
  if tipo not in ('entrada', 'intervalo_inicio', 'intervalo_fim', 'saida') then
    raise exception 'Batida desconhecida: %', tipo using errcode = '22023';
  end if;
  if origem not in ('celular', 'computador') then
    origem := 'computador';
  end if;
  if not public.ponto_ligado_de(v_eu) then
    raise exception 'O ponto não está ligado para a sua secretaria.' using errcode = '42501';
  end if;

  -- Uma batida por vez por pessoa (dois cliques seguidos não passam juntos).
  perform pg_advisory_xact_lock(hashtext('ponto:' || v_eu));

  select b.tipo into v_ultimo
    from public.ponto_batidas b
   where b.profile_id = v_eu and b.dia = v_dia and b.desfeita_em is null
   order by b.hora desc, b.id desc
   limit 1;

  v_ok := case tipo
    when 'entrada'          then v_ultimo is null or v_ultimo = 'saida'
    when 'intervalo_inicio' then v_ultimo in ('entrada', 'intervalo_fim')
    when 'intervalo_fim'    then v_ultimo = 'intervalo_inicio'
    when 'saida'            then v_ultimo in ('entrada', 'intervalo_fim')
  end;
  if not coalesce(v_ok, false) then
    raise exception '%', case
      when tipo = 'entrada' and v_ultimo = 'intervalo_inicio'
        then 'Você está em intervalo. Use "Voltar do intervalo".'
      when tipo = 'entrada' then 'O ponto já está aberto.'
      when v_ultimo = 'intervalo_inicio' and tipo = 'saida'
        then 'Volte do intervalo antes de fechar o ponto.'
      when v_ultimo = 'intervalo_inicio' then 'Você já está em intervalo.'
      when tipo = 'intervalo_fim' then 'Você não está em intervalo.'
      else 'Abra o ponto primeiro.'
    end using errcode = '23514';
  end if;

  insert into public.ponto_batidas
    (profile_id, secretaria_id, superintendencia_id, tipo, hora, dia, origem)
  select p.id, p.secretaria_id, p.superintendencia_id, tipo, now(), v_dia, origem
    from public.profiles p
   where p.id = v_eu
  returning * into v_nova;
  return v_nova;
end $$;

-- Desfaz a última batida da pessoa, se foi há menos de 1 minuto.
create or replace function public.desfazer_batida()
returns public.ponto_batidas
language plpgsql volatile security definer set search_path = public as $$
declare
  v_eu   text := public.meu_profile_id();
  v_b    public.ponto_batidas;
begin
  if v_eu is null then
    raise exception 'Entre no sistema para desfazer.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('ponto:' || v_eu));

  select * into v_b
    from public.ponto_batidas b
   where b.profile_id = v_eu and b.desfeita_em is null
   order by b.hora desc, b.id desc
   limit 1;

  if v_b.id is null or v_b.incluida_por is not null
     or v_b.hora < now() - interval '1 minute' then
    raise exception 'Passou o prazo para desfazer. Peça a correção ao gestor.'
      using errcode = '23514';
  end if;

  update public.ponto_batidas set desfeita_em = now()
   where id = v_b.id
  returning * into v_b;
  return v_b;
end $$;

-- Estado de hoje da pessoa logada, numa chamada só.
create or replace function public.ponto_meu_dia()
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'ligado', public.ponto_ligado_de(public.meu_profile_id()),
    'agora',  now(),
    'dia',    public.ponto_hoje(),
    'batidas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', b.id, 'tipo', b.tipo, 'hora', b.hora,
               'origem', b.origem, 'desfeita_em', b.desfeita_em)
             order by b.hora, b.id)
        from public.ponto_batidas b
       where b.profile_id = public.meu_profile_id()
         and b.dia = public.ponto_hoje()
    ), '[]'::jsonb)
  )
$$;

revoke all on function public.bater_ponto(text, text) from public, anon;
revoke all on function public.desfazer_batida() from public, anon;
revoke all on function public.ponto_meu_dia() from public, anon;
grant execute on function public.bater_ponto(text, text) to authenticated;
grant execute on function public.desfazer_batida() to authenticated;
grant execute on function public.ponto_meu_dia() to authenticated;
