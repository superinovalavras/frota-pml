-- =====================================================================
-- CGA — migration 0038: Ponto — jornada por pessoa e leitura do mês
-- =====================================================================
-- Ver docs/modulos/ponto.md (§4 e §13). Não muda nada para quem usa a frota.
--
--   • ponto_jornadas            : carga diária (minutos) de cada pessoa.
--                                 Sem linha = jornada padrão de 8h (480 min).
--   • ponto_definir_jornada(pessoa, carga_min)
--                               : o responsável pela unidade (ou quem tem
--                                 ponto.aprovar / ponto.configurar nela, ou
--                                 o Master) ajusta. carga_min null = volta
--                                 ao padrão.
--   • ponto_meu_periodo(de, ate): jornada e batidas da pessoa logada entre
--                                 duas datas (até 62 dias), numa chamada só.
--
-- Idempotente. Pré-requisitos: 0001..0037 aplicadas.
-- =====================================================================

create table if not exists public.ponto_jornadas (
  profile_id     text primary key references public.profiles(id) on delete cascade,
  carga_min      integer not null,
  atualizada_em  timestamptz not null default now(),
  atualizada_por text references public.profiles(id) on delete set null
);

alter table public.ponto_jornadas drop constraint if exists ponto_jornadas_carga_check;
alter table public.ponto_jornadas add constraint ponto_jornadas_carga_check
  check (carga_min between 60 and 720);

-- Leitura: a própria pessoa e quem cuida do ponto da unidade dela.
alter table public.ponto_jornadas enable row level security;
drop policy if exists "sel_ponto_jornadas" on public.ponto_jornadas;
create policy "sel_ponto_jornadas" on public.ponto_jornadas
  for select to authenticated using (
    profile_id = public.meu_profile_id()
    or exists (
      select 1 from public.profiles p
       where p.id = ponto_jornadas.profile_id
         and (public.pode('ponto.aprovar', p.secretaria_id, p.superintendencia_id)
           or public.pode('ponto.configurar', p.secretaria_id, p.superintendencia_id)
           or public.pode('ponto.relatorios', p.secretaria_id, p.superintendencia_id))
    )
  );
-- Sem política de escrita: só pela função abaixo.
revoke all on public.ponto_jornadas from anon;
revoke insert, update, delete on public.ponto_jornadas from authenticated;
grant select on public.ponto_jornadas to authenticated;

-- Jornada diária da pessoa, em minutos (padrão 480).
create or replace function public.ponto_jornada_de(pid text)
returns integer
language sql stable security definer set search_path = public as $$
  select coalesce((select j.carga_min from public.ponto_jornadas j where j.profile_id = pid), 480)
$$;
revoke all on function public.ponto_jornada_de(text) from public, anon, authenticated;
grant execute on function public.ponto_jornada_de(text) to service_role;

-- Ajusta (ou volta ao padrão, com null) a jornada de uma pessoa.
create or replace function public.ponto_definir_jornada(pessoa text, carga_min integer)
returns void
language plpgsql volatile security definer set search_path = public as $$
declare
  v_eu text := public.meu_profile_id();
  v_p  public.profiles;
begin
  if v_eu is null then
    raise exception 'Entre no sistema.' using errcode = '42501';
  end if;
  select * into v_p from public.profiles where id = pessoa;
  if v_p.id is null then
    raise exception 'Pessoa não encontrada.' using errcode = '22023';
  end if;
  if not (public.pode('ponto.aprovar', v_p.secretaria_id, v_p.superintendencia_id)
       or public.pode('ponto.configurar', v_p.secretaria_id, v_p.superintendencia_id)) then
    raise exception 'Você não cuida do ponto desta pessoa.' using errcode = '42501';
  end if;

  if carga_min is null or carga_min = 480 then
    delete from public.ponto_jornadas where profile_id = pessoa;
    return;
  end if;
  if carga_min < 60 or carga_min > 720 then
    raise exception 'A jornada vai de 1h a 12h por dia.' using errcode = '22023';
  end if;
  insert into public.ponto_jornadas (profile_id, carga_min, atualizada_em, atualizada_por)
  values (pessoa, carga_min, now(), v_eu)
  on conflict (profile_id) do update set
    carga_min = excluded.carga_min,
    atualizada_em = excluded.atualizada_em,
    atualizada_por = excluded.atualizada_por;
end $$;

-- Jornada e batidas da pessoa logada entre duas datas.
create or replace function public.ponto_meu_periodo(de date, ate date)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_eu text := public.meu_profile_id();
begin
  if v_eu is null then
    raise exception 'Entre no sistema.' using errcode = '42501';
  end if;
  if de is null or ate is null or ate < de or ate - de > 62 then
    raise exception 'Período inválido (até 62 dias).' using errcode = '22023';
  end if;
  return jsonb_build_object(
    'hoje', public.ponto_hoje(),
    -- Primeiro dia com batida: antes dele não há falta (o ponto não valia).
    'primeiro_dia', (select min(b.dia) from public.ponto_batidas b
                      where b.profile_id = v_eu and b.desfeita_em is null),
    'jornada', jsonb_build_object(
      'carga_min', public.ponto_jornada_de(v_eu),
      'padrao', not exists (select 1 from public.ponto_jornadas j where j.profile_id = v_eu)
    ),
    'batidas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', b.id, 'tipo', b.tipo, 'hora', b.hora, 'dia', b.dia,
               'origem', b.origem, 'desfeita_em', b.desfeita_em)
             order by b.hora, b.id)
        from public.ponto_batidas b
       where b.profile_id = v_eu
         and b.dia between de and ate
    ), '[]'::jsonb)
  );
end $$;

revoke all on function public.ponto_definir_jornada(text, integer) from public, anon;
revoke all on function public.ponto_meu_periodo(date, date) from public, anon;
grant execute on function public.ponto_definir_jornada(text, integer) to authenticated;
grant execute on function public.ponto_meu_periodo(date, date) to authenticated;
