-- =====================================================================
-- CGA — migration 0034: módulo Consultas da Sala Mineira
-- =====================================================================
-- Ver docs/modulos/consultas.md. Não muda nada para quem usa a frota:
--
--   • modulos             : entra o módulo "consultas", DESLIGADO
--                           (disponivel = false até o piloto).
--   • permissoes_catalogo : consultas.atualizar (trocar as planilhas).
--   • consultas_*         : tabelas de zoneamento e cadastro imobiliário.
--                           Nenhum dado pessoal (só códigos, CEP,
--                           logradouro e número do cadastro).
--                           Só leitura, para quem tem o módulo ligado na
--                           secretaria (ou é Master). Ninguém grava direto.
--   • consultas_trocar(base, linhas, dados_de) : troca uma base inteira.
--   • consultas_tabelas()                      : zonas, CEPs e CNAEs numa
--                                                chamada só (para a tela).
--   • consultas_cadastros(numeros) / consultas_cadastros_do_cep(cep).
--
-- Tabelas "consultas_*" em public pelo mesmo motivo do Ponto (0033): a API
-- só enxerga o schema public.
--
-- Idempotente. Pré-requisitos: 0001..0033 aplicadas.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Catálogo: módulo e permissão
-- ---------------------------------------------------------------------
insert into public.modulos (id, nome, descricao, icone, ordem, disponivel) values
  ('consultas', 'Consultas da Sala Mineira',
   'Zoneamento (CEP × atividade) e cadastro imobiliário × CEP.', 'search', 6, false)
on conflict (id) do update set
  nome = excluded.nome, descricao = excluded.descricao, icone = excluded.icone,
  ordem = excluded.ordem;
-- "disponivel" não é sobrescrito (o piloto liga e rodar de novo não desliga).

insert into public.permissoes_catalogo
  (chave, modulo_id, area, rotulo, descricao, chave_legada, ordem, so_master) values
  ('consultas.atualizar', 'consultas', 'consultas', 'Atualizar as tabelas das consultas',
   'Troca as planilhas de zoneamento e de cadastro imobiliário usadas nas consultas.',
   null, 80, false)
on conflict (chave) do update set
  modulo_id = excluded.modulo_id, area = excluded.area, rotulo = excluded.rotulo,
  descricao = excluded.descricao, chave_legada = excluded.chave_legada,
  ordem = excluded.ordem, so_master = excluded.so_master;

-- ---------------------------------------------------------------------
-- 2) Quem consulta e quem atualiza
-- ---------------------------------------------------------------------

-- Consulta: Master, ou módulo pronto e ligado na secretaria da pessoa.
create or replace function public.consultas_liberado()
returns boolean
language sql stable security definer set search_path = public as $$
  select public.eh_master() or exists (
    select 1
    from public.profiles p
    join public.modulos m on m.id = 'consultas' and m.disponivel
    where p.id = public.meu_profile_id()
      and p.ativo
      and public.modulo_ligado(p.secretaria_id, 'consultas')
  )
$$;
revoke all on function public.consultas_liberado() from public, anon;
grant execute on function public.consultas_liberado() to authenticated, service_role;

-- Atualiza: Master, ou quem consulta e é responsável ou tem a permissão.
create or replace function public.consultas_pode_atualizar()
returns boolean
language sql stable security definer set search_path = public as $$
  select public.eh_master() or (
    public.consultas_liberado() and (
      public.sou_responsavel()
      or public.tenho_alguma_permissao('consultas.atualizar')
    )
  )
$$;
revoke all on function public.consultas_pode_atualizar() from public, anon;
grant execute on function public.consultas_pode_atualizar() to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 3) Tabelas
-- ---------------------------------------------------------------------
create table if not exists public.consultas_zonas (
  codigo         text primary key check (codigo ~ '^[A-Z][A-Z0-9]{0,9}$'),
  nome           text not null default '',
  analise_manual boolean not null default false,
  ordem          int not null default 0
);

-- Descrições oficiais da CNAE 2.3 (IBGE/CONCLA), subclasse com 7 dígitos.
create table if not exists public.consultas_cnaes (
  codigo    text primary key check (codigo ~ '^\d{7}$'),
  descricao text not null default ''
);

-- Em que zonas cada CNAE é permitido. Sem chave estrangeira: a planilha
-- pode trazer zona ou CNAE fora das outras listas (a tela avisa).
create table if not exists public.consultas_zona_cnae (
  zona text not null check (zona ~ '^[A-Z][A-Z0-9]{0,9}$'),
  cnae text not null check (cnae ~ '^\d{7}$'),
  primary key (zona, cnae)
);
create index if not exists consultas_zona_cnae_cnae on public.consultas_zona_cnae (cnae);

-- Por quais zonas passa cada CEP (um CEP pode ter mais de uma zona).
create table if not exists public.consultas_zona_cep (
  cep        text not null check (cep ~ '^\d{8}$'),
  zona       text not null check (zona ~ '^[A-Z][A-Z0-9]{0,9}$'),
  logradouro text not null default '',
  primary key (cep, zona, logradouro)
);

create table if not exists public.consultas_cadastro_cep (
  cadastro int primary key check (cadastro > 0),
  cep      text not null check (cep ~ '^\d{8}$')
);
create index if not exists consultas_cadastro_cep_cep on public.consultas_cadastro_cep (cep);

-- Uma linha por base: de quando são os dados e quem trocou por último.
create table if not exists public.consultas_bases (
  base           text primary key
                 check (base in ('zonas', 'cnaes', 'zona_cnae', 'zona_cep', 'cadastro_cep')),
  dados_de       date not null default current_date,
  atualizado_em  timestamptz not null default now(),
  atualizado_por text references public.profiles(id) on delete set null,
  linhas         int not null default 0
);

-- RLS: só leitura, para quem consulta. Ninguém grava direto.
do $$
declare t text;
begin
  foreach t in array array['consultas_zonas', 'consultas_cnaes', 'consultas_zona_cnae',
                           'consultas_zona_cep', 'consultas_cadastro_cep', 'consultas_bases']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('drop policy if exists "sel_%s" on public.%I', t, t);
    execute format('create policy "sel_%s" on public.%I for select to authenticated
                    using ((select public.consultas_liberado()))', t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 4) Leitura para a tela
-- ---------------------------------------------------------------------

-- Tudo o que a consulta de zoneamento usa, no formato da página antiga:
--   zonas : { "ZCE": "Zona Central", … }       manuais : ["ZEIS", …]
--   ceps  : [[cep, "rua A / rua B", [zonas]]]  cnaes   : [[cnae, descrição, [zonas]]]
--   bases : { base: {dados_de, atualizado_em, linhas} }
--   cadastros: { total, maior }
-- Uma checagem de acesso no começo (sem módulo, vem tudo vazio) e
-- agregações de uma vez só: a RLS linha a linha estourava o tempo limite.
create or replace function public.consultas_tabelas()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.consultas_liberado() then
    return jsonb_build_object('zonas', '{}'::jsonb, 'manuais', '[]'::jsonb,
      'ceps', '[]'::jsonb, 'cnaes', '[]'::jsonb, 'bases', '{}'::jsonb,
      'cadastros', jsonb_build_object('total', 0, 'maior', 0));
  end if;
  return (
    with ordem_zona as (
      select u.z, o.nome, coalesce(o.ordem, 999) as ordem
      from (select zona as z from public.consultas_zona_cep
            union select zona from public.consultas_zona_cnae
            union select codigo from public.consultas_zonas) u
      left join public.consultas_zonas o on o.codigo = u.z
    ),
    cep_ruas as (
      select cep, coalesce(string_agg(distinct nullif(logradouro, ''), ' / '), '') as ruas
      from public.consultas_zona_cep group by cep
    ),
    cep_zonas as (
      select c.cep, jsonb_agg(c.zona order by oz.ordem, c.zona) as zonas
      from (select distinct cep, zona from public.consultas_zona_cep) c
      join ordem_zona oz on oz.z = c.zona
      group by c.cep
    ),
    cnae_zonas as (
      select zc.cnae, jsonb_agg(zc.zona order by oz.ordem, zc.zona) as zonas
      from public.consultas_zona_cnae zc
      join ordem_zona oz on oz.z = zc.zona
      group by zc.cnae
    ),
    cods as (
      select codigo as cod from public.consultas_cnaes
      union select cnae from public.consultas_zona_cnae
    )
    select jsonb_build_object(
      'zonas', (select coalesce(jsonb_object_agg(z, coalesce(nome, '')), '{}'::jsonb) from ordem_zona),
      'manuais', (select coalesce(jsonb_agg(codigo order by ordem, codigo), '[]'::jsonb)
                  from public.consultas_zonas where analise_manual),
      'ceps', (select coalesce(jsonb_agg(jsonb_build_array(r.cep, r.ruas, z.zonas) order by r.cep), '[]'::jsonb)
               from cep_ruas r join cep_zonas z on z.cep = r.cep),
      'cnaes', (select coalesce(jsonb_agg(jsonb_build_array(c.cod, coalesce(d.descricao, ''),
                                  coalesce(z.zonas, '[]'::jsonb)) order by c.cod), '[]'::jsonb)
                from cods c
                left join public.consultas_cnaes d on d.codigo = c.cod
                left join cnae_zonas z on z.cnae = c.cod),
      'bases', (select coalesce(jsonb_object_agg(base, jsonb_build_object(
                  'dados_de', dados_de, 'atualizado_em', atualizado_em, 'linhas', linhas)), '{}'::jsonb)
                from public.consultas_bases),
      'cadastros', (select jsonb_build_object('total', count(*), 'maior', coalesce(max(cadastro), 0))
                    from public.consultas_cadastro_cep)
    )
  );
end;
$$;
revoke all on function public.consultas_tabelas() from public, anon;
grant execute on function public.consultas_tabelas() to authenticated, service_role;

-- CEP de cada cadastro pedido: { "123": "37200001", … } (os que não existem ficam de fora).
create or replace function public.consultas_cadastros(p_numeros int[])
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(cadastro::text, cep), '{}'::jsonb)
  from public.consultas_cadastro_cep
  where cadastro = any (p_numeros[1:5000])
    and public.consultas_liberado()
$$;
revoke all on function public.consultas_cadastros(int[]) from public, anon;
grant execute on function public.consultas_cadastros(int[]) to authenticated, service_role;

-- Cadastros de um CEP, em ordem: [12, 345, …]
create or replace function public.consultas_cadastros_do_cep(p_cep text)
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(cadastro order by cadastro), '[]'::jsonb)
  from public.consultas_cadastro_cep
  where cep = p_cep
    and public.consultas_liberado()
$$;
revoke all on function public.consultas_cadastros_do_cep(text) from public, anon;
grant execute on function public.consultas_cadastros_do_cep(text) to authenticated, service_role;

-- Lista inteira [[cadastro, cep], …], para comparar antes de trocar (tela
-- Atualizar dados). Só para quem pode atualizar.
create or replace function public.consultas_cadastros_todos()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.consultas_pode_atualizar() then
    return '[]'::jsonb;
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_array(cadastro, cep) order by cadastro), '[]'::jsonb)
          from public.consultas_cadastro_cep);
end;
$$;
revoke all on function public.consultas_cadastros_todos() from public, anon;
grant execute on function public.consultas_cadastros_todos() to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 5) Troca de uma base inteira
-- ---------------------------------------------------------------------
-- p_linhas é uma lista de listas, conforme a base:
--   zonas        : [codigo, nome, analise_manual (true/false)]  (a ordem da lista vale)
--   cnaes        : [codigo, descricao]
--   zona_cnae    : [zona, cnae]
--   zona_cep     : [zona, cep, logradouro]
--   cadastro_cep : [cadastro, cep]
-- Linhas inválidas ou repetidas são descartadas. Lista vazia é recusada
-- (evita apagar uma base por engano). Devolve quantas linhas ficaram.
create or replace function public.consultas_trocar(
  p_base text, p_linhas jsonb, p_dados_de date default current_date)
returns int
language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  if not (coalesce(auth.role(), '') = 'service_role' or public.consultas_pode_atualizar()) then
    raise exception 'Sem permissão para atualizar as tabelas das consultas.'
      using errcode = '42501';
  end if;
  if p_base not in ('zonas', 'cnaes', 'zona_cnae', 'zona_cep', 'cadastro_cep') then
    raise exception 'Base desconhecida: %', p_base;
  end if;
  if jsonb_typeof(p_linhas) <> 'array' or jsonb_array_length(p_linhas) = 0 then
    raise exception 'A planilha veio vazia. Nada foi trocado.';
  end if;

  if p_base = 'zonas' then
    delete from public.consultas_zonas where true;
    insert into public.consultas_zonas (codigo, nome, analise_manual, ordem)
    select distinct on (cod) cod, nome, manual, i
    from (
      select upper(trim(l->>0)) as cod, trim(coalesce(l->>1, '')) as nome,
             coalesce((l->>2)::boolean, false) as manual, i::int
      from jsonb_array_elements(p_linhas) with ordinality as e(l, i)
    ) t
    where cod ~ '^[A-Z][A-Z0-9]{0,9}$'
    order by cod, i;

  elsif p_base = 'cnaes' then
    delete from public.consultas_cnaes where true;
    insert into public.consultas_cnaes (codigo, descricao)
    select distinct on (cod) cod, descr
    from (
      select lpad(regexp_replace(l->>0, '\D', '', 'g'), 7, '0') as cod,
             trim(coalesce(l->>1, '')) as descr
      from jsonb_array_elements(p_linhas) l
    ) t
    where cod ~ '^\d{7}$'
    order by cod;

  elsif p_base = 'zona_cnae' then
    delete from public.consultas_zona_cnae where true;
    insert into public.consultas_zona_cnae (zona, cnae)
    select distinct upper(trim(l->>0)), lpad(regexp_replace(l->>1, '\D', '', 'g'), 7, '0')
    from jsonb_array_elements(p_linhas) l
    where upper(trim(l->>0)) ~ '^[A-Z][A-Z0-9]{0,9}$'
      and lpad(regexp_replace(l->>1, '\D', '', 'g'), 7, '0') ~ '^\d{7}$';

  elsif p_base = 'zona_cep' then
    delete from public.consultas_zona_cep where true;
    insert into public.consultas_zona_cep (zona, cep, logradouro)
    select distinct upper(trim(l->>0)), regexp_replace(l->>1, '\D', '', 'g'),
           trim(coalesce(l->>2, ''))
    from jsonb_array_elements(p_linhas) l
    where upper(trim(l->>0)) ~ '^[A-Z][A-Z0-9]{0,9}$'
      and regexp_replace(l->>1, '\D', '', 'g') ~ '^\d{8}$';

  else
    -- 62 mil linhas: grava só a diferença (apagar e gravar tudo de novo
    -- chegava perto do tempo limite da API).
    with novo as (
      select distinct on (cad) cad, cep
      from (
        select nullif(ltrim(regexp_replace(l->>0, '\D', '', 'g'), '0'), '') as cad_txt,
               regexp_replace(l->>1, '\D', '', 'g') as cep, i
        from jsonb_array_elements(p_linhas) with ordinality as e(l, i)
      ) t
      cross join lateral (
        select case when cad_txt ~ '^\d{1,9}$' then cad_txt::int end as cad) c
      where cad is not null and cep ~ '^\d{8}$'
      order by cad, i desc   -- cadastro repetido: vale a última linha
    ),
    apagados as (
      delete from public.consultas_cadastro_cep c
      where not exists (select 1 from novo x where x.cad = c.cadastro)
    ),
    gravados as (
      insert into public.consultas_cadastro_cep (cadastro, cep)
      select cad, cep from novo
      on conflict (cadastro) do update set cep = excluded.cep
        where public.consultas_cadastro_cep.cep is distinct from excluded.cep
    )
    select count(*) into n from novo;
  end if;

  if p_base <> 'cadastro_cep' then
    get diagnostics n = row_count;
  end if;
  if n = 0 then
    raise exception 'Nenhuma linha válida na planilha. Nada foi trocado.';
  end if;

  insert into public.consultas_bases (base, dados_de, atualizado_em, atualizado_por, linhas)
  values (p_base, coalesce(p_dados_de, current_date), now(), public.meu_profile_id(), n)
  on conflict (base) do update set
    dados_de = excluded.dados_de, atualizado_em = excluded.atualizado_em,
    atualizado_por = excluded.atualizado_por, linhas = excluded.linhas;
  return n;
end;
$$;
revoke all on function public.consultas_trocar(text, jsonb, date) from public, anon;
grant execute on function public.consultas_trocar(text, jsonb, date) to authenticated, service_role;
