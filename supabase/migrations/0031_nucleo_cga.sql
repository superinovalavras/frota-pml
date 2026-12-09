-- =====================================================================
-- CGA — migration 0031: núcleo (Fase 1, parte 1a)
-- =====================================================================
-- Ver docs/CGA.md e docs/CGA-fase1.md. Não muda nada para quem usa a frota:
--
--   • modulos             : catálogo de módulos (nucleo, frota, sprint, diario,
--                           loteamentos).
--   • secretaria_modulos  : módulos ligados por secretaria. Toda secretaria que
--                           existe ganha a Frota ligada; secretaria nova também
--                           (até a tela de módulos da parte 1d existir).
--   • permissoes_catalogo : todas as permissões, com prefixo de módulo
--                           (frota.veiculos_editar…), área da tela e a chave
--                           antiga (veiculos_editar…). As linhas gravadas
--                           continuam com a chave antiga até a 0032; o banco
--                           aceita as duas formas.
--   • pacotes             : Líder, Organizador, Gestor de frota, Portaria,
--                           Motorista. Aplicar um pacote liga as permissões
--                           dele, marcadas com pacote_id.
--   • nucleo.permissoes_conceder : quem a recebe distribui permissões na
--                           unidade dele e abaixo, mas só as que ele mesmo tem,
--                           e nunca esta própria permissão (só o responsável
--                           da unidade e o Master dão "conceder").
--
-- Idempotente. Pré-requisitos: 0001..0030 aplicadas.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Módulos
-- ---------------------------------------------------------------------
create table if not exists public.modulos (
  id        text primary key,
  nome      text not null,
  descricao text not null default '',
  icone     text not null default '',
  ordem     int  not null default 0,
  -- false = ainda não pode ser ligado (módulo em construção)
  disponivel boolean not null default false
);

insert into public.modulos (id, nome, descricao, icone, ordem, disponivel) values
  ('nucleo',      'Pessoas e estrutura', 'Pessoas, unidades, permissões e avisos.', 'users',      0, true),
  ('frota',       'Frota',               'Veículos, reservas, manutenção e portaria.', 'car',     1, true),
  ('sprint',      'Sprint',              'Quadros de tarefas por equipe.',         'kanban',      2, false),
  ('diario',      'Leis e Diário',       'Consulta ao Diário Oficial e às leis.',  'scale',       3, false),
  ('loteamentos', 'Loteamentos',         'Acompanhamento dos loteamentos no Aprova.', 'map',      4, false)
on conflict (id) do update set
  nome = excluded.nome, descricao = excluded.descricao, icone = excluded.icone,
  ordem = excluded.ordem;
-- "disponivel" não é sobrescrito: quem liga um módulo em produção não perde
-- a marca ao rodar a migration de novo.

alter table public.modulos enable row level security;
drop policy if exists "sel_modulos" on public.modulos;
create policy "sel_modulos" on public.modulos
  for select to authenticated using (true);
-- Sem escrita pelo app: o catálogo muda por migration.

create table if not exists public.secretaria_modulos (
  secretaria_id text not null references public.secretarias(id) on delete cascade,
  modulo_id     text not null references public.modulos(id) on delete cascade,
  ligado_por    text references public.profiles(id) on delete set null,
  ligado_em     timestamptz not null default now(),
  primary key (secretaria_id, modulo_id)
);

-- O núcleo não é ligado por secretaria: vale sempre.
alter table public.secretaria_modulos
  drop constraint if exists secretaria_modulos_sem_nucleo;
alter table public.secretaria_modulos
  add constraint secretaria_modulos_sem_nucleo check (modulo_id <> 'nucleo');

insert into public.secretaria_modulos (secretaria_id, modulo_id)
select s.id, 'frota' from public.secretarias s
on conflict do nothing;

create or replace function public.trg_secretaria_liga_frota()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.secretaria_modulos (secretaria_id, modulo_id)
  values (new.id, 'frota')
  on conflict do nothing;
  return new;
end $$;

drop trigger if exists secretarias_liga_frota on public.secretarias;
create trigger secretarias_liga_frota
  after insert on public.secretarias
  for each row execute function public.trg_secretaria_liga_frota();

create or replace function public.trg_secretaria_modulos_autor()
returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null then
    new.ligado_por := public.meu_profile_id();
  end if;
  return new;
end $$;

drop trigger if exists secretaria_modulos_autor on public.secretaria_modulos;
create trigger secretaria_modulos_autor
  before insert on public.secretaria_modulos
  for each row execute function public.trg_secretaria_modulos_autor();

-- O módulo está ligado para a secretaria? (núcleo: sempre)
create or replace function public.modulo_ligado(sec text, modulo text)
returns boolean
language sql stable security definer set search_path = public as $$
  select modulo = 'nucleo' or exists (
    select 1 from public.secretaria_modulos m
    where m.secretaria_id = sec and m.modulo_id = modulo
  )
$$;
revoke all on function public.modulo_ligado(text, text) from public, anon;
grant execute on function public.modulo_ligado(text, text) to authenticated, service_role;

alter table public.secretaria_modulos enable row level security;
drop policy if exists "sel_secretaria_modulos" on public.secretaria_modulos;
create policy "sel_secretaria_modulos" on public.secretaria_modulos
  for select to authenticated using (true);
drop policy if exists "ins_secretaria_modulos" on public.secretaria_modulos;
create policy "ins_secretaria_modulos" on public.secretaria_modulos
  for insert to authenticated with check (
    public.eh_master()
    and exists (select 1 from public.modulos m
                where m.id = modulo_id and m.disponivel)
  );
drop policy if exists "del_secretaria_modulos" on public.secretaria_modulos;
create policy "del_secretaria_modulos" on public.secretaria_modulos
  for delete to authenticated using (public.eh_master());

-- ---------------------------------------------------------------------
-- 2) Catálogo de permissões
-- ---------------------------------------------------------------------
create table if not exists public.permissoes_catalogo (
  chave        text primary key,
  modulo_id    text not null references public.modulos(id),
  -- área da tela de permissões: pessoas | sprint | frota | diario | avisos
  area         text not null,
  rotulo       text not null,
  descricao    text not null default '',
  chave_legada text unique,
  ordem        int  not null default 0,
  -- só o Master concede (ex.: frota.geral)
  so_master    boolean not null default false
);

insert into public.permissoes_catalogo
  (chave, modulo_id, area, rotulo, descricao, chave_legada, ordem, so_master) values
  -- Pessoas e estrutura
  ('nucleo.pessoas_cadastrar',   'nucleo', 'pessoas', 'Cadastrar pessoas',
     'Cadastra colegas na unidade. Não dá função acima da própria.', 'pessoas_cadastrar', 10, false),
  ('nucleo.pessoas_editar',      'nucleo', 'pessoas', 'Editar pessoas',
     'Edita colegas da unidade. Não mexe em responsáveis nem em si mesmo.', 'pessoas_editar', 11, false),
  ('nucleo.pessoas_desativar',   'nucleo', 'pessoas', 'Desativar e reativar pessoas',
     'Bloqueia o login de colegas da unidade (e libera de novo).', 'pessoas_desativar', 12, false),
  ('nucleo.unidades_editar',     'nucleo', 'pessoas', 'Montar a estrutura',
     'Cria e edita subdivisões abaixo da unidade. Não nomeia responsáveis.', 'unidades_editar', 13, false),
  ('nucleo.permissoes_conceder', 'nucleo', 'pessoas', 'Distribuir permissões',
     'Dá e tira permissões e pacotes de colegas da unidade, só os que ela mesma tem.', null, 14, false),
  -- Sprint (módulo ainda desligado)
  ('sprint.gerir',               'sprint', 'sprint', 'Gerir sprints',
     'Cria sprints e organiza os quadros da unidade.', null, 20, false),
  ('sprint.ver_secretaria',      'sprint', 'sprint', 'Ver as sprints da secretaria',
     'Acompanha os quadros de todas as equipes da unidade e abaixo.', null, 21, false),
  -- Frota
  ('frota.veiculos_editar',      'frota', 'frota', 'Cadastrar e editar veículos',
     'Cadastra veículos e edita os dados dos que já existem.', 'veiculos_editar', 30, false),
  ('frota.veiculos_compartilhar','frota', 'frota', 'Compartilhar veículos',
     'Libera o uso do veículo para outras secretarias.', 'veiculos_compartilhar', 31, false),
  ('frota.veiculos_manutencao',  'frota', 'frota', 'Cuidar da manutenção',
     'Põe em manutenção, devolve à frota e resolve defeitos relatados.', 'veiculos_manutencao', 32, false),
  ('frota.veiculos_excluir',     'frota', 'frota', 'Excluir veículos',
     'Apaga veículos do cadastro.', 'veiculos_excluir', 33, false),
  ('frota.reservas_por_outro',   'frota', 'frota', 'Reservar por outra pessoa',
     'Faz reservas em nome de colegas da unidade.', 'reservas_por_outro', 34, false),
  ('frota.reservas_editar',      'frota', 'frota', 'Editar e cancelar reservas de outros',
     'Altera ou cancela reservas dos veículos da unidade.', 'reservas_editar', 35, false),
  ('frota.reservas_aprovar',     'frota', 'frota', 'Aprovar reservas',
     'Aprova ou recusa reservas pendentes dos veículos da unidade.', 'reservas_aprovar', 36, false),
  ('frota.reservas_excluir',     'frota', 'frota', 'Excluir reservas',
     'Apaga reservas dos veículos da unidade.', 'reservas_excluir', 37, false),
  ('frota.relatorios',           'frota', 'frota', 'Ver reservas da equipe',
     'Vê as reservas da equipe da unidade.', 'relatorios', 38, false),
  ('frota.portaria',             'frota', 'frota', 'Abrir o painel da portaria',
     'Abre o painel da portaria com os veículos que já enxerga.', 'portaria', 39, false),
  ('frota.motorista',            'frota', 'frota', 'Motorista',
     'Aparece como motorista nas reservas (exige CNH cadastrada).', null, 40, false),
  ('frota.geral',                'frota', 'frota', 'Gestão da frota geral',
     'Vê e edita os veículos de todas as secretarias (Transporte).', 'frota_geral', 41, true),
  -- Leis e Diário (módulo ainda desligado)
  ('diario.consultar',           'diario', 'diario', 'Consultar leis e Diário',
     'Busca no Diário Oficial e nas leis da cidade.', null, 50, false),
  -- Avisos e configurações
  ('nucleo.comunicados',         'nucleo', 'avisos', 'Enviar comunicados',
     'Envia avisos à própria secretaria (e a outras, se quiser).', 'comunicados', 60, false)
on conflict (chave) do update set
  modulo_id = excluded.modulo_id, area = excluded.area, rotulo = excluded.rotulo,
  descricao = excluded.descricao, chave_legada = excluded.chave_legada,
  ordem = excluded.ordem, so_master = excluded.so_master;

alter table public.permissoes_catalogo enable row level security;
drop policy if exists "sel_permissoes_catalogo" on public.permissoes_catalogo;
create policy "sel_permissoes_catalogo" on public.permissoes_catalogo
  for select to authenticated using (true);

-- Chave nova a partir de qualquer forma (antiga ou nova). Desconhecida:
-- devolve como veio.
create or replace function public.chave_permissao(p text)
returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select c.chave from public.permissoes_catalogo c
      where c.chave = p or c.chave_legada = p
      limit 1),
    p)
$$;
grant execute on function public.chave_permissao(text) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 3) Pacotes
-- ---------------------------------------------------------------------
create table if not exists public.pacotes (
  id        text primary key,
  nome      text not null,
  descricao text not null default '',
  ordem     int  not null default 0
);

create table if not exists public.pacote_permissoes (
  pacote_id text not null references public.pacotes(id) on delete cascade,
  chave     text not null references public.permissoes_catalogo(chave) on delete cascade,
  primary key (pacote_id, chave)
);

insert into public.pacotes (id, nome, descricao, ordem) values
  ('lider',         'Líder',           'Coordena a equipe: sprints, aprovação de reservas e cadastro de colegas.', 1),
  ('organizador',   'Organizador',     'Organiza o sistema da unidade: estrutura, cadastro de pessoas e avisos. Não distribui permissões.', 2),
  ('gestor_frota',  'Gestor de frota', 'Cuida dos veículos e das reservas da unidade.', 3),
  ('portaria',      'Portaria',        'Registra saídas e chegadas na portaria.', 4),
  ('motorista',     'Motorista',       'Aparece como motorista (exige CNH cadastrada).', 5)
on conflict (id) do update set
  nome = excluded.nome, descricao = excluded.descricao, ordem = excluded.ordem;

-- Itens: refeitos a cada execução para o catálogo ficar igual ao arquivo.
delete from public.pacote_permissoes
 where pacote_id in ('lider', 'organizador', 'gestor_frota', 'portaria', 'motorista');
insert into public.pacote_permissoes (pacote_id, chave) values
  ('lider', 'sprint.gerir'),
  ('lider', 'sprint.ver_secretaria'),
  ('lider', 'frota.reservas_aprovar'),
  ('lider', 'frota.relatorios'),
  ('lider', 'nucleo.pessoas_cadastrar'),
  ('lider', 'nucleo.pessoas_editar'),
  ('organizador', 'nucleo.unidades_editar'),
  ('organizador', 'nucleo.pessoas_cadastrar'),
  ('organizador', 'nucleo.pessoas_editar'),
  ('organizador', 'nucleo.comunicados'),
  ('gestor_frota', 'frota.veiculos_editar'),
  ('gestor_frota', 'frota.veiculos_compartilhar'),
  ('gestor_frota', 'frota.veiculos_manutencao'),
  ('gestor_frota', 'frota.veiculos_excluir'),
  ('gestor_frota', 'frota.reservas_por_outro'),
  ('gestor_frota', 'frota.reservas_editar'),
  ('gestor_frota', 'frota.reservas_aprovar'),
  ('gestor_frota', 'frota.reservas_excluir'),
  ('portaria', 'frota.portaria'),
  ('motorista', 'frota.motorista');

alter table public.pacotes enable row level security;
drop policy if exists "sel_pacotes" on public.pacotes;
create policy "sel_pacotes" on public.pacotes
  for select to authenticated using (true);
alter table public.pacote_permissoes enable row level security;
drop policy if exists "sel_pacote_permissoes" on public.pacote_permissoes;
create policy "sel_pacote_permissoes" on public.pacote_permissoes
  for select to authenticated using (true);

-- ---------------------------------------------------------------------
-- 4) permissoes_usuario: aceita o catálogo inteiro e marca o pacote
-- ---------------------------------------------------------------------
alter table public.permissoes_usuario
  add column if not exists pacote_id text
    references public.pacotes(id) on delete set null;
alter table public.permissoes_historico
  add column if not exists pacote_id text
    references public.pacotes(id) on delete set null;

-- A lista fixa da 0023 sai; quem confere agora é o trigger, pelo catálogo.
alter table public.permissoes_usuario
  drop constraint if exists permissoes_usuario_permissao_check;

create or replace function public.trg_permissoes_usuario()
returns trigger
language plpgsql set search_path = public as $$
begin
  if not exists (select 1 from public.permissoes_catalogo c
                  where c.chave = new.permissao or c.chave_legada = new.permissao) then
    raise exception 'Permissão desconhecida: %', new.permissao
      using errcode = 'check_violation';
  end if;
  if auth.uid() is not null then
    new.concedida_por := public.meu_profile_id();
  end if;
  if public.chave_permissao(new.permissao) <> 'frota.geral' then
    select p.secretaria_id, p.superintendencia_id
      into new.secretaria_id, new.superintendencia_id
      from public.profiles p
     where p.id = new.profile_id;
  end if;
  return new;
end $$;

-- Histórico com o pacote de origem.
create or replace function public.trg_permissoes_historico()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_motivo text := coalesce(nullif(current_setting('frota.motivo_permissao', true), ''), 'manual');
  v_autor  text := case when auth.uid() is null then null else public.meu_profile_id() end;
begin
  if tg_op = 'INSERT' then
    insert into public.permissoes_historico
      (profile_id, permissao, acao, motivo, feito_por, concedida_por,
       secretaria_id, superintendencia_id, pacote_id)
    values
      (new.profile_id, new.permissao, 'concedida', 'manual', coalesce(v_autor, new.concedida_por),
       new.concedida_por, new.secretaria_id, new.superintendencia_id, new.pacote_id);
    return new;
  end if;
  if exists (select 1 from public.profiles p where p.id = old.profile_id) then
    insert into public.permissoes_historico
      (profile_id, permissao, acao, motivo, feito_por, concedida_por,
       secretaria_id, superintendencia_id, pacote_id)
    values
      (old.profile_id, old.permissao, 'revogada', v_motivo, v_autor,
       old.concedida_por, old.secretaria_id, old.superintendencia_id, old.pacote_id);
  end if;
  return old;
end $$;

-- ---------------------------------------------------------------------
-- 5) Funções de permissão: chave antiga ou nova, e "conceder" delegado
-- ---------------------------------------------------------------------

-- A permissão continua valendo? Quem concedeu precisa ainda gerir a unidade
-- OU ter "Distribuir permissões" nela (menos para a própria "Distribuir",
-- que só o responsável dá). Comunicados: a secretaria inteira.
-- Não há recursão sem fim: a "Distribuir" de quem concedeu só vale se foi
-- dada por um responsável.
create or replace function public.permissao_valida(
  concedente text, perm text, sec text, sup text
) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  v_chave text := public.chave_permissao(perm);
  v_sup   text := case when v_chave = 'nucleo.comunicados' then null else sup end;
begin
  if concedente is null then
    return false;
  end if;
  if public.gere_unidade_de(concedente, sec, v_sup) then
    return true;
  end if;
  -- plpgsql garante a ordem: a "Distribuir" nunca chega a esta linha
  -- (só vale se dada por responsável), então não há recursão.
  if v_chave = 'nucleo.permissoes_conceder' then
    return false;
  end if;
  return public.tem_permissao_de(concedente, 'nucleo.permissoes_conceder', sec, v_sup);
end $$;

create or replace function public.tem_permissao_de(
  pid text, perm text, sec text, sup text
) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.permissoes_usuario x
    join public.profiles p on p.id = x.profile_id
    where x.profile_id = pid
      and public.chave_permissao(x.permissao) = public.chave_permissao(perm)
      and p.ativo
      and x.secretaria_id = sec
      and (
        x.superintendencia_id is null
        or (sup is not null
            and x.superintendencia_id in (select public.subdivisao_e_acima(sup)))
      )
      and public.permissao_valida(x.concedida_por, x.permissao,
                                  x.secretaria_id, x.superintendencia_id)
  )
$$;

create or replace function public.tem_alguma_permissao_de(pid text, perm text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.permissoes_usuario x
    join public.profiles p on p.id = x.profile_id
    where x.profile_id = pid
      and public.chave_permissao(x.permissao) = public.chave_permissao(perm)
      and p.ativo
      and public.permissao_valida(x.concedida_por, x.permissao,
                                  x.secretaria_id, x.superintendencia_id)
  )
$$;

create or replace function public.tem_frota_geral_de(pid text) returns boolean
  language sql stable security definer set search_path = public as $$
  select public.eh_master_de(pid) or exists (
    select 1 from public.permissoes_usuario x
    where x.profile_id = pid
      and public.chave_permissao(x.permissao) = 'frota.geral'
  ) $$;

-- Quem está logado pode conceder/revogar `perm` para esta pessoa?
--   • frota.geral (e o que for "só Master"): só o Master.
--   • Módulo da permissão precisa estar ligado na secretaria da pessoa.
--   • Responsável pela unidade da pessoa (ou Master): tudo.
--   • Quem tem "Distribuir permissões" na unidade da pessoa: só o que ele
--     mesmo pode ali, e nunca a própria "Distribuir".
--   • Comunicados: na secretaria inteira.
--   • Nunca a si mesmo, ao Master, a outro responsável ou a pessoa desativada.
create or replace function public.pode_conceder(alvo text, perm text)
returns boolean
language sql stable security definer set search_path = public as $$
  with c as (
    select k.chave, k.modulo_id, k.so_master
      from public.permissoes_catalogo k
     where k.chave = perm or k.chave_legada = perm
     limit 1
  )
  select case
    when not exists (select 1 from c) then false
    when (select so_master from c) then public.eh_master()
    else exists (
      select 1 from public.profiles a
      where a.id = alvo
        and a.id <> public.meu_profile_id()
        and a.ativo
        and not a.master
        and not public.eh_responsavel_de(a.id)
        and public.modulo_ligado(a.secretaria_id, (select modulo_id from c))
        and (
          -- responsável (ou Master)
          (public.gere_unidade(a.secretaria_id, a.superintendencia_id)
           and ((select chave from c) <> 'nucleo.comunicados'
                or public.gere_unidade(a.secretaria_id, null)))
          or
          -- "Distribuir permissões" delegada
          ((select chave from c) <> 'nucleo.permissoes_conceder'
           and public.pode('nucleo.permissoes_conceder', a.secretaria_id,
                 case when (select chave from c) = 'nucleo.comunicados'
                      then null else a.superintendencia_id end)
           and (case when (select chave from c) = 'nucleo.comunicados'
                     then public.pode_comunicados()
                     else public.pode((select chave from c),
                                      a.secretaria_id, a.superintendencia_id)
                end))
        )
    )
  end
$$;

-- Revogar: quem gere a unidade registrada na linha, ou quem tem "Distribuir
-- permissões" nela (menos a própria "Distribuir"). Nunca a si mesmo.
drop policy if exists "del_permissoes_usuario" on public.permissoes_usuario;
create policy "del_permissoes_usuario" on public.permissoes_usuario
  for delete to authenticated using (
    case
      when public.chave_permissao(permissao) = 'frota.geral' then public.eh_master()
      else profile_id <> public.meu_profile_id()
           and secretaria_id is not null
           and (
             public.gere_unidade(secretaria_id, superintendencia_id)
             or (public.chave_permissao(permissao) <> 'nucleo.permissoes_conceder'
                 and public.pode('nucleo.permissoes_conceder',
                                 secretaria_id, superintendencia_id))
           )
    end
  );

-- Limpeza: chave antiga ou nova.
create or replace function public.limpar_permissoes_orfas(p_motivo text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('frota.motivo_permissao', p_motivo, true);
  delete from public.permissoes_usuario x
   where public.chave_permissao(x.permissao) <> 'frota.geral'
     and not public.permissao_valida(x.concedida_por, x.permissao,
                                     x.secretaria_id, x.superintendencia_id);
  perform set_config('frota.motivo_permissao', '', true);
end $$;
revoke all on function public.limpar_permissoes_orfas(text) from public, anon, authenticated;

-- Quem perdeu "Distribuir permissões": o que ele deu cai junto.
create or replace function public.trg_permissoes_conceder_saiu()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.chave_permissao(old.permissao) = 'nucleo.permissoes_conceder' then
    perform public.limpar_permissoes_orfas('concedente_saiu');
  end if;
  return null;
end $$;

drop trigger if exists permissoes_usuario_conceder_saiu on public.permissoes_usuario;
create trigger permissoes_usuario_conceder_saiu
  after delete on public.permissoes_usuario
  for each row execute function public.trg_permissoes_conceder_saiu();

-- ---------------------------------------------------------------------
-- 6) Pacotes: aplicar e retirar
-- ---------------------------------------------------------------------
-- Liga cada permissão do pacote que quem está logado pode conceder e que
-- a pessoa ainda não tem. Devolve quantas ligou. Passa pela RLS normal.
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
    -- Grava a chave nova: só a tela da parte 1c chama esta função, e ela
    -- vai ao ar junto com o app que entende as chaves novas.
    insert into public.permissoes_usuario (profile_id, permissao, pacote_id)
    values (alvo, v_chave, pacote);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- Tira o que veio do pacote. Se outro pacote que a pessoa tem também traz
-- a permissão, ela passa a contar como desse outro em vez de sumir
-- (ex.: Líder e Gestor de frota têm "Aprovar reservas"). A regra de quem
-- pode tirar é a mesma de del_permissoes_usuario; a função roda como dona
-- da tabela só para poder trocar o pacote_id (não há UPDATE pelo app).
create or replace function public.retirar_pacote(alvo text, pacote text)
returns int
language plpgsql security definer set search_path = public as $$
declare
  r       record;
  v_chave text;
  v_outro text;
  v_n     int := 0;
begin
  if auth.uid() is null then
    raise exception 'Precisa estar logado.';
  end if;
  for r in
    select * from public.permissoes_usuario x
     where x.profile_id = alvo and x.pacote_id = pacote
  loop
    v_chave := public.chave_permissao(r.permissao);
    -- Mesma regra de quem pode retirar (del_permissoes_usuario).
    continue when not (
      r.profile_id <> public.meu_profile_id()
      and r.secretaria_id is not null
      and (
        public.gere_unidade(r.secretaria_id, r.superintendencia_id)
        or (v_chave <> 'nucleo.permissoes_conceder'
            and public.pode('nucleo.permissoes_conceder',
                            r.secretaria_id, r.superintendencia_id))
      )
    );
    -- Outro pacote que a pessoa tem e que também traz esta permissão?
    select pp.pacote_id into v_outro
      from public.pacote_permissoes pp
     where pp.chave = v_chave
       and pp.pacote_id <> pacote
       and exists (select 1 from public.permissoes_usuario y
                    where y.profile_id = alvo and y.pacote_id = pp.pacote_id)
     order by pp.pacote_id
     limit 1;
    if v_outro is not null then
      update public.permissoes_usuario set pacote_id = v_outro where id = r.id;
    else
      delete from public.permissoes_usuario where id = r.id;
    end if;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

revoke all on function public.aplicar_pacote(text, text) from public, anon;
revoke all on function public.retirar_pacote(text, text) from public, anon;
grant execute on function public.aplicar_pacote(text, text) to authenticated;
grant execute on function public.retirar_pacote(text, text) to authenticated;
