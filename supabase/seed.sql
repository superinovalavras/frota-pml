-- =====================================================================
-- FROTA PML — Seed do BANCO LOCAL de testes
-- =====================================================================
-- Só para o Supabase local (Docker): `npx supabase db reset` roda as
-- migrations e este arquivo. NUNCA colar no banco de produção — cria
-- contas de login com senha conhecida.
--
-- Tudo aqui é fictício. Um perfil de teste para cada tipo de acesso:
--
--   e-mail (@teste.local)       quem é
--   master@teste.local          Master
--   gestor.sec@teste.local      responsável pela SDES inteira
--   gestor.sub@teste.local      responsável só pela INOV (e o LAB abaixo)
--   servidor@teste.local        servidor do LAB (abaixo da INOV)
--   servidor.reg@teste.local    servidor da REG (fora do galho da INOV)
--   motorista@teste.local       motorista da SDES
--   frota@teste.local           Transporte (SEMAD) com "Gestão da frota geral"
--   portaria@teste.local        portaria
--   gestor.sms@teste.local      responsável pela SMS (outra secretaria)
--   servidor.sms@teste.local    servidor da SMS
--
-- Senha de todos: teste-frota-local
--
-- As datas das reservas são relativas a now(), para o banco sempre ter
-- pendentes, viagens em andamento e histórico recente.
-- =====================================================================

-- ÓRGÃOS -------------------------------------------------------------
insert into public.secretarias (id, nome, sigla) values
  -- As 12 secretarias reais de Lavras (só nome e sigla). As três primeiras
  -- mantêm o id e a sigla antigos, que os perfis de teste usam.
  ('sec-sdes',   'Secretaria Municipal de Desenvolvimento Econômico, Urbanismo e Inovação', 'SDES'),
  ('sec-semad',  'Secretaria Municipal de Administração e Recursos Humanos',               'SEMAD'),
  ('sec-sms',    'Secretaria Municipal de Saúde',                                          'SMS'),
  ('sec-smfp',   'Secretaria Municipal de Fazenda e Planejamento',                         'SMFP'),
  ('sec-smgri',  'Secretaria Municipal de Governo e Relações Institucionais',              'SMGRI'),
  ('sec-sme',    'Secretaria Municipal de Educação',                                       'SME'),
  ('sec-smdsc',  'Secretaria Municipal de Desenvolvimento Social e Cidadania',             'SMDSC'),
  ('sec-smos',   'Secretaria Municipal de Obras e Serviços',                               'SMOS'),
  ('sec-smsptm', 'Secretaria Municipal de Segurança Pública, Trânsito e Mobilidade Urbana','SMSPTMU'),
  ('sec-smma',   'Secretaria Municipal de Meio Ambiente',                                  'SMMA'),
  ('sec-smagro', 'Secretaria Municipal de Agronegócios',                                   'SMAGRO'),
  ('sec-smelt',  'Secretaria Municipal de Esporte, Lazer e Turismo',                       'SMELT')
on conflict (id) do nothing;

-- ÁRVORE: SDES → INOV → LAB ; SDES → REG ; SEMAD → TRANSP ------------
insert into public.superintendencias (id, nome, sigla, secretaria_id, parent_id, tipo) values
  ('sup-inov',   'Superintendência de Inovação', 'INOV',   'sec-sdes',  null,       'superintendencia'),
  ('sup-lab',    'Laboratório de Inovação',      'LAB',    'sec-sdes',  'sup-inov', 'setor'),
  ('sup-reg',    'Regulação Urbana',             'REG',    'sec-sdes',  null,       'diretoria'),
  ('sup-transp', 'Transporte',                   'TRANSP', 'sec-semad', null,       'setor')
on conflict (id) do nothing;

-- FUNÇÕES (a Portaria vem da migration 0016) --------------------------
insert into public.funcoes (id, nome, hierarquia, nivel_acesso, sistema, eh_motorista, eh_master) values
  ('f-master',          'Master',           1,  'master',   true,  false, true),
  ('f-secretario',      'Secretário(a)',    3,  'gestor',   false, false, false),
  ('f-superintendente', 'Superintendente',  4,  'gestor',   false, false, false),
  ('f-servidor',        'Servidor(a)',      10, 'servidor', false, false, false),
  ('f-motorista',       'Motorista',        99, 'servidor', true,  true,  false)
on conflict (id) do nothing;

-- CONTAS DE LOGIN (auth) ---------------------------------------------
-- id do auth = uuid fixo, para o profile apontar para ele.
do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('00000000-0000-4000-a000-000000000001'::uuid, 'master@teste.local'),
      ('00000000-0000-4000-a000-000000000002'::uuid, 'gestor.sec@teste.local'),
      ('00000000-0000-4000-a000-000000000003'::uuid, 'gestor.sub@teste.local'),
      ('00000000-0000-4000-a000-000000000004'::uuid, 'servidor@teste.local'),
      ('00000000-0000-4000-a000-000000000005'::uuid, 'servidor.reg@teste.local'),
      ('00000000-0000-4000-a000-000000000006'::uuid, 'motorista@teste.local'),
      ('00000000-0000-4000-a000-000000000007'::uuid, 'frota@teste.local'),
      ('00000000-0000-4000-a000-000000000008'::uuid, 'portaria@teste.local'),
      ('00000000-0000-4000-a000-000000000009'::uuid, 'gestor.sms@teste.local'),
      ('00000000-0000-4000-a000-000000000010'::uuid, 'servidor.sms@teste.local')
    ) as t(id, email)
  loop
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at,
      confirmation_token, recovery_token, email_change, email_change_token_new
    ) values (
      '00000000-0000-0000-0000-000000000000', r.id, 'authenticated',
      'authenticated', r.email,
      extensions.crypt('teste-frota-local', extensions.gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}', '{}',
      now(), now(), '', '', '', ''
    ) on conflict (id) do nothing;

    insert into auth.identities (
      id, user_id, provider_id, provider, identity_data,
      last_sign_in_at, created_at, updated_at
    ) values (
      gen_random_uuid(), r.id, r.id::text, 'email',
      jsonb_build_object('sub', r.id::text, 'email', r.email, 'email_verified', true),
      now(), now(), now()
    ) on conflict do nothing;
  end loop;
end $$;

-- PERFIS -------------------------------------------------------------
-- `perfil` é recalculado pelo trigger (0020) a partir da função/master.
insert into public.profiles
  (id, auth_user_id, nome, cpf, masp, email, cargo, funcao_id, perfil, hierarquia,
   secretaria_id, superintendencia_id, telefone,
   cnh_categoria, cnh_numero, cnh_validade, master)
values
  ('t-master', '00000000-0000-4000-a000-000000000001', 'Teste Master',
   '00000000001', '9000001', 'master@teste.local', 'Administrador (teste)',
   'f-master', 'master', 1, 'sec-sdes', null, '35900000001',
   null, null, null, true),
  ('t-gestor-sec', '00000000-0000-4000-a000-000000000002', 'Teste Gestor Secretaria',
   '00000000002', '9000002', 'gestor.sec@teste.local', 'Secretário (teste)',
   'f-secretario', 'gestor', 3, 'sec-sdes', null, '35900000002',
   'B', '00000000002', '2030-01-01', false),
  -- Função de servidor de propósito: o acesso de gestor vem da árvore.
  ('t-gestor-sub', '00000000-0000-4000-a000-000000000003', 'Teste Gestor Subunidade',
   '00000000003', '9000003', 'gestor.sub@teste.local', 'Superintendente (teste)',
   'f-servidor', 'servidor', 10, 'sec-sdes', 'sup-inov', '35900000003',
   'B', '00000000003', '2030-01-01', false),
  ('t-servidor', '00000000-0000-4000-a000-000000000004', 'Teste Servidor LAB',
   '00000000004', '9000004', 'servidor@teste.local', 'Analista (teste)',
   'f-servidor', 'servidor', 10, 'sec-sdes', 'sup-lab', '35900000004',
   'B', '00000000004', '2030-01-01', false),
  ('t-servidor-reg', '00000000-0000-4000-a000-000000000005', 'Teste Servidor REG',
   '00000000005', '9000005', 'servidor.reg@teste.local', 'Fiscal (teste)',
   'f-servidor', 'servidor', 10, 'sec-sdes', 'sup-reg', '35900000005',
   null, null, null, false),
  ('t-motorista', '00000000-0000-4000-a000-000000000006', 'Teste Motorista',
   '00000000006', '9000006', 'motorista@teste.local', 'Motorista (teste)',
   'f-motorista', 'servidor', 99, 'sec-sdes', null, '35900000006',
   'D', '00000000006', '2030-01-01', false),
  ('t-frota', '00000000-0000-4000-a000-000000000007', 'Teste Frota Geral',
   '00000000007', '9000007', 'frota@teste.local', 'Transporte (teste)',
   'f-servidor', 'servidor', 10, 'sec-semad', 'sup-transp', '35900000007',
   'D', '00000000007', '2030-01-01', false),
  ('t-portaria', '00000000-0000-4000-a000-000000000008', 'Teste Portaria',
   '00000000008', '9000008', 'portaria@teste.local', 'Porteiro (teste)',
   'f-portaria', 'portaria', 100, 'sec-semad', null, '35900000008',
   null, null, null, false),
  ('t-gestor-sms', '00000000-0000-4000-a000-000000000009', 'Teste Gestor SMS',
   '00000000009', '9000009', 'gestor.sms@teste.local', 'Secretário (teste)',
   'f-secretario', 'gestor', 3, 'sec-sms', null, '35900000009',
   'B', '00000000009', '2030-01-01', false),
  ('t-servidor-sms', '00000000-0000-4000-a000-000000000010', 'Teste Servidor SMS',
   '00000000010', '9000010', 'servidor.sms@teste.local', 'Enfermeiro (teste)',
   'f-servidor', 'servidor', 10, 'sec-sms', null, '35900000010',
   'B', '00000000010', '2030-01-01', false)
on conflict (id) do nothing;

-- RESPONSÁVEIS (árvore) e PERMISSÕES --------------------------------
insert into public.unidade_responsaveis (secretaria_id, superintendencia_id, profile_id) values
  ('sec-sdes', null,       't-gestor-sec'),
  ('sec-sdes', 'sup-inov', 't-gestor-sub'),
  ('sec-sms',  null,       't-gestor-sms')
on conflict do nothing;

insert into public.permissoes_usuario (profile_id, permissao)
select 't-frota', 'frota_geral'
where not exists (
  select 1 from public.permissoes_usuario
  where profile_id = 't-frota' and permissao = 'frota_geral'
);

-- PERMISSÕES AVULSAS (0023) -------------------------------------------
-- servidor (LAB) é o "gestor da frota" do LAB, dado pelo gestor da INOV.
-- servidor.reg (REG) cuida de pessoas e comunicados, dado pelo secretário.
-- motorista (raiz da SDES) reserva por outros, dado pelo secretário.
-- A unidade de cada linha é preenchida pelo trigger (a da pessoa).
insert into public.permissoes_usuario (profile_id, permissao, concedida_por) values
  ('t-servidor',     'veiculos_editar',    't-gestor-sub'),
  ('t-servidor',     'reservas_aprovar',   't-gestor-sub'),
  ('t-servidor',     'relatorios',         't-gestor-sub'),
  ('t-servidor-reg', 'pessoas_cadastrar',  't-gestor-sec'),
  ('t-servidor-reg', 'pessoas_editar',     't-gestor-sec'),
  ('t-servidor-reg', 'comunicados',        't-gestor-sec'),
  ('t-motorista',    'reservas_por_outro', 't-gestor-sec')
on conflict do nothing;

-- VEÍCULOS -----------------------------------------------------------
insert into public.veiculos
  (id, placa, modelo, marca, ano, cor, cnh_exigida, lugares,
   secretaria_id, superintendencia_id, status, km_atual, secretarias_visiveis)
values
  -- SDES: frota geral da secretaria (um compartilhado com a SMS)
  ('v-sdes-1', 'TST-1A01', 'Polo',     'Volkswagen', 2022, 'Branco', 'B', 5,
   'sec-sdes', null, 'disponivel', 20000, '{sec-sms}'),
  ('v-sdes-2', 'TST-1A02', 'Sprinter', 'Mercedes-Benz', 2019, 'Branco', 'D', 16,
   'sec-sdes', null, 'disponivel', 95000, '{}'),
  -- SDES por unidade
  ('v-inov-1', 'TST-2B01', 'Mobi',     'Fiat', 2020, 'Branco', 'B', 5,
   'sec-sdes', 'sup-inov', 'disponivel', 38000, '{}'),
  ('v-lab-1',  'TST-2B02', 'Kwid',     'Renault', 2023, 'Prata', 'B', 5,
   'sec-sdes', 'sup-lab', 'disponivel', 8000, '{}'),
  ('v-reg-1',  'TST-3C01', 'Strada',   'Fiat', 2021, 'Prata', 'B', 2,
   'sec-sdes', 'sup-reg', 'disponivel', 62000, '{}'),
  -- SEMAD
  ('v-semad-1', 'TST-4D01', 'Gol',     'Volkswagen', 2018, 'Branco', 'B', 5,
   'sec-semad', null, 'disponivel', 120000, '{}'),
  ('v-transp-1','TST-4D02', 'Master',  'Renault', 2020, 'Branco', 'D', 15,
   'sec-semad', 'sup-transp', 'disponivel', 80000, '{}'),
  -- SMS (um compartilhado com a SDES, outro não)
  ('v-sms-1', 'TST-5E01', 'Onix',      'Chevrolet', 2022, 'Preto', 'B', 5,
   'sec-sms', null, 'disponivel', 30000, '{sec-sdes}'),
  ('v-sms-2', 'TST-5E02', 'Ducato',    'Fiat', 2019, 'Branco', 'D', 9,
   'sec-sms', null, 'disponivel', 140000, '{}')
on conflict (id) do nothing;

-- RESERVAS -----------------------------------------------------------
insert into public.agendamentos
  (id, veiculo_id, solicitante_id, motorista_id, inicio, fim,
   destino, finalidade, passageiros, status,
   checkin_em, km_saida, checkout_em, km_retorno)
values
  -- Pendentes para aprovar (gestor da INOV / da SDES)
  ('a-pend-1', 'v-inov-1', 't-servidor', null,
   date_trunc('hour', now()) + interval '1 day 9 hours',
   date_trunc('hour', now()) + interval '1 day 12 hours',
   'Centro de Lavras', 'Visita técnica', '[]', 'pendente', null, null, null, null),
  ('a-pend-2', 'v-sdes-2', 't-servidor-reg', 't-motorista',
   date_trunc('hour', now()) + interval '2 days 8 hours',
   date_trunc('hour', now()) + interval '2 days 17 hours',
   'Belo Horizonte', 'Reunião na SEDE', '[{"tipo":"usuario","usuarioId":"t-servidor"}]',
   'pendente', null, null, null, null),
  -- Confirmada no futuro
  ('a-conf-1', 'v-lab-1', 't-servidor', null,
   date_trunc('hour', now()) + interval '3 days 14 hours',
   date_trunc('hour', now()) + interval '3 days 16 hours',
   'UFLA', 'Oficina', '[]', 'confirmado', null, null, null, null),
  -- Em andamento e ATRASADA (devia ter voltado há 2h)
  ('a-and-1', 'v-reg-1', 't-servidor-reg', null,
   now() - interval '6 hours', now() - interval '2 hours',
   'Distrito industrial', 'Fiscalização', '[]', 'em_andamento',
   now() - interval '6 hours' + interval '5 minutes', 62000, null, null),
  -- Concluídas: uma no horário, uma que saiu e voltou atrasada
  ('a-conc-1', 'v-sdes-1', 't-gestor-sec', 't-motorista',
   now() - interval '3 days 8 hours', now() - interval '3 days 4 hours',
   'Varginha', 'Evento regional', '[]', 'concluido',
   now() - interval '3 days 8 hours', 19800, now() - interval '3 days 4 hours' - interval '10 minutes', 20000),
  ('a-conc-2', 'v-inov-1', 't-gestor-sub', null,
   now() - interval '5 days 10 hours', now() - interval '5 days 7 hours',
   'Prefeitura', 'Reunião', '[]', 'concluido',
   now() - interval '5 days 10 hours' + interval '40 minutes', 37900,
   now() - interval '5 days 7 hours' + interval '50 minutes', 38000),
  ('a-canc-1', 'v-lab-1', 't-servidor', null,
   now() - interval '8 days', now() - interval '8 days' + interval '2 hours',
   'UFLA', 'Oficina cancelada', '[]', 'cancelado', null, null, null, null),
  -- Equipe da INOV/LAB em carro EMPRESTADO da SMS, NÃO compartilhado com
  -- a SDES (reservado pela frota geral). Só aparece para o gestor com a 0021.
  ('a-emp-1', 'v-sms-2', 't-frota', 't-servidor',
   now() - interval '2 days 9 hours', now() - interval '2 days 5 hours',
   'Lavras → Perdões', 'Apoio à campanha de vacinação', '[]', 'concluido',
   now() - interval '2 days 9 hours', 139700, now() - interval '2 days 5 hours', 140000),
  -- Equipe em carro compartilhado da SMS
  ('a-emp-2', 'v-sms-1', 't-servidor', null,
   now() - interval '1 day 10 hours', now() - interval '1 day 8 hours',
   'Hospital Vaz Monteiro', 'Entrega de material', '[]', 'concluido',
   now() - interval '1 day 10 hours', 29950, now() - interval '1 day 8 hours', 30000),
  -- Outras secretarias (para a comparação da frota geral)
  ('a-sms-1', 'v-sms-1', 't-servidor-sms', null,
   now() - interval '4 days 9 hours', now() - interval '4 days 6 hours',
   'UBS Centro', 'Visita domiciliar', '[]', 'concluido',
   now() - interval '4 days 9 hours', 29800, now() - interval '4 days 6 hours' + interval '30 minutes', 29950),
  ('a-semad-1', 'v-transp-1', 't-frota', 't-frota',
   now() - interval '6 days 9 hours', now() - interval '6 days 5 hours',
   'Garagem municipal', 'Revisão', '[]', 'concluido',
   now() - interval '6 days 9 hours', 79800, now() - interval '6 days 5 hours', 80000)
on conflict (id) do nothing;

update public.veiculos set status = 'em_uso' where id = 'v-reg-1';
