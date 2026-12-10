# Módulo Sprint — plano

Traz para a CGA a Sprint que hoje roda em `superinova-plataforma.vercel.app`
(código em `sites/superinova-plataforma`). Lá ela serve só a uma equipe, a da Superintendência
de Inovação. Aqui **qualquer gestor monta uma sprint e escolhe quem participa**, de qualquer
equipe ou secretaria. Segue a receita do `docs/CGA.md` §4 e o desenho de casa e apps do §6.1.
Fase 3 do `docs/CGA.md` §10.

**Situação:** plano revisto com o Ramon em 09/12/2026, para aprovação. Nada de código até ele aprovar.

**Palavras:** **sprint** é o quadro de trabalho (o método: colunas, cartões, semana a semana),
com nome, gestores e participantes. Ex.: "Sprint da Superintendência", "Prêmio 2026".
**Semana** é o período que o gestor abre dentro da sprint (o que a equipe hoje chama de
"abrir nova sprint"). As tarefas continuam de uma semana para a outra.

---

## 1. O que a Sprint faz hoje

Um app (Vite + React + Supabase próprio, no projeto LVRS) com uma equipe só.

### Telas da equipe (todo mundo)
| Tela | O que faz |
|---|---|
| **Quadro da semana** | colunas por status com cor (Backlog, Rotinas, A fazer, Agarrado, Em andamento, Revisão, Concluído). Arrasta o cartão de uma coluna para outra. A ordem das colunas é da equipe (arrasta o título ou usa ‹ ›). Cabeçalho: "Sprint de 14 a 19 de outubro · dia 3 de 6". Botões **Abrir nova sprint** e **Nova tarefa** |
| **Por pessoa** | uma coluna por pessoa, com o Backlog sempre à vista |
| **Lista de tarefas** | tabela com todas, ordenável, inclui o Histórico |
| **Histórico** | o que foi arquivado; filtra por período, copia ou baixa a tabela |
| **Meu perfil** | nome, cargo, foto e senha |

Em todas: **faixa de pessoas** no topo (clicar filtra por pessoa, fica lembrado), busca,
filtro por prioridade e por tipo de atividade. Shift + rodinha rola o quadro de lado.

### Tarefa (painel lateral, salva sozinho)
Título, status, data (um dia ou início → término), responsáveis (vários), prioridade
(Urgente a Irrelevante), tipo de atividade (os 7 OKRs da Superintendência + Extra), frente
(SMDEUI, SUBPRU, LVRS+, Redesim+Livre), observações e um texto livre com negrito, listas e links.
Mostra "atrasada" (vermelho) e "perto do prazo" (3 dias). Excluir pede confirmação.
Tarefa nova já vem com data de hoje até a próxima segunda.

### Sprint
- Fica guardada como uma lista de datas (`config.sprints`); a última é a atual.
- **Abrir nova sprint:** escolhe início e fim e, se houver concluídas, pergunta se manda para o
  Histórico. Qualquer membro abre.
- **Mandar para o Histórico** fica no topo da coluna Concluído e pede confirmação.

### Área do gestor (papel gestor ou admin)
| Tela | O que faz |
|---|---|
| **Visão geral** | números (abertas, atrasadas, agarradas, entregas da semana × semana passada, vencem até segunda, paradas há 7+ dias), barra do **compromisso da semana** (entregue / no prazo / atrasada), entregas por semana nas últimas 12, listas de atrasadas e paradas, agenda dos próximos 14 dias, carga por pessoa, pontos de atenção |
| **Equipe** | comparativo e acompanhamento pessoa a pessoa |
| **Objetivos** | esforço por tipo de atividade: abertas, entregas em 90 dias, atrasadas, última entrega |
| **Relatório** | escolhe período (quadrimestre, mês, semana, ano ou datas), pessoas e tipo; mostra a prévia e baixa planilha (.xlsx) com aba de atividades e aba de resumo por eixo e por pessoa. Os eixos são as 7 seções do relatório quadrimestral oficial |
| **Configurar equipe** | quem está na equipe, e-mail, cargo, papel |

### Dados (Supabase LVRS)
`pessoas` (equipe própria, com papel membro/gestor/admin), `tarefas` (responsáveis numa lista
de ids), `config` (ordem das colunas, sprints), `feriados`. Toda a equipe lê e edita tudo.
Tempo real ligado. Fora isso: gamificação (já desligada, não vem) e a busca no Diário Oficial
(vira o módulo Leis e Diário, não vem aqui).

### O que muda ao trazer
- **Pessoas e login** passam a ser os da CGA (`profiles`). Acaba a lista própria de pessoas,
  o "primeiro acesso" e a tela Configurar equipe.
- **Uma sprint deixa de ser "a equipe".** Quem participa é escolhido pelo gestor, de qualquer
  unidade ou secretaria, e uma pessoa pode estar em várias sprints.
- **Gestor** passa a ser um papel **dentro de cada sprint** (quem criou e quem ele marcar).
- O que é **só da Superintendência** (os 7 OKRs, as frentes, os eixos do relatório) vira
  **configuração de cada sprint**.

---

## 2. Decisões (combinadas com o Ramon em 09/12/2026)

### 2.1 Onde mora
**Ferramenta de equipe**, a principal: primeiro item do bloco "Ferramentas da equipe" do menu
da CGA. Sem barra de cima nem endereço próprio (não é app com marca).

O item aparece para quem tem o módulo `sprint` ligado na unidade (para poder criar) **ou**
participa de alguma sprint (o convidado de outra secretaria também acha a dele). Para isso o
item ganha uma regra própria em `lib/navigation.ts` (`pode`), além do `modulo`.

### 2.2 A sprint e quem participa
- **Quem cria:** o responsável por uma unidade (`gere_unidade`) ou quem recebeu a permissão
  **"Gerir sprints"** (`sprint.gerir`, já existe), com o módulo ligado na unidade dele. Quem
  cria vira **gestor** da sprint.
- **Participantes:** o gestor busca pelo **nome ou MASP** e adiciona qualquer pessoa ativa da
  CGA, de qualquer equipe ou secretaria. Pode **tirar** a qualquer momento (as tarefas da
  pessoa ficam, com o nome dela, no histórico).
- **Uma pessoa pode estar em várias sprints.**
- **Mais de um gestor:** o gestor pode marcar outro participante como gestor (ex.: um de cada
  secretaria num projeto conjunto). Sempre fica pelo menos um.
- **Abrir a semana:** os gestores abrem; e o gestor pode dar a autorização **"Pode abrir a
  semana"** a participantes que ele escolher, um por um.
- A sprint guarda a **unidade de quem criou** (a "dona"). Serve para o secretário acompanhar
  (§2.5) e para o relatório.

### 2.3 Quem faz o quê
| Quem | Pode |
|---|---|
| **Participante** | ver a sprint, criar, editar, mover e concluir tarefas (todos editam, como hoje). Excluir só a tarefa que criou |
| Participante com **"Pode abrir a semana"** | o de cima + abrir a semana |
| **Gestor da sprint** | tudo acima + pôr e tirar pessoas, marcar gestores, dar "Pode abrir a semana", configurar (colunas, tipos de atividade), mandar concluídas para o Histórico, excluir qualquer tarefa, ver a **tela do gestor** e o **relatório**, arquivar a sprint |
| Quem tem `sprint.ver_secretaria` | ver, só lendo, as sprints cuja unidade dona é a dele ou está abaixo |
| **Master** | tudo |

As permissões `sprint.gerir` e `sprint.ver_secretaria` e o pacote Líder **já existem** (0031).
Não precisa de permissão nova no catálogo; os papéis de gestor e "pode abrir a semana" são da
própria sprint.

### 2.4 Feito para quem usa pouco o computador
1. **Criar a sprint é um passo a passo de 3 telas**, com botões grandes:
   1. **Nome e colunas:** "Como vai se chamar?" e um modelo pronto de colunas:
      **Simples** (A fazer · Fazendo · Pronto) ou **Completo** (o da Superintendência hoje).
      Dá para mudar depois.
   2. **Quem participa:** busca por nome ou MASP; um atalho "Pôr toda a minha equipe" traz de
      uma vez quem está lotado na unidade do gestor.
   3. **A primeira semana:** já vem de segunda a segunda, com a frase de confirmação.
2. **Mover a tarefa dos dois jeitos:** arrastando (como hoje) e, no cartão aberto, com botões
   grandes com o nome de cada coluna ("Mover para: Fazendo"). No celular, o quadro vira **abas
   por coluna** em vez de rolar de lado.
3. **Tarefa nova: só o título é obrigatório.** Os outros campos (prazo, responsáveis,
   prioridade, tipo, observações, texto) aparecem logo abaixo, já preenchidos com o padrão
   (responsável = eu, coluna = a primeira, prazo = próxima segunda, pedido da equipe). Quem
   quiser muda; quem não quiser só clica em Criar.
4. **Botão "Minhas tarefas"** em cima do quadro (o filtro por pessoa continua, com as fotos).
5. **Confirmar antes do que não volta** (excluir, mandar para o Histórico, tirar pessoa),
   com o diálogo de confirmação que a CGA já tem.
6. Texto da tarefa: caixa de texto simples; links viram clicáveis sozinhos. O que já veio com
   marcação (negrito, listas) aparece formatado.
7. Letra grande, Outfit, azul #2039EF, o tema da CGA (claro e escuro pelo seletor que ela já
   tem). Feito com a skill `impeccable`. Testar com alguém de fora da Superintendência antes de
   ligar para outra equipe (§6).

### 2.5 Telas de acompanhamento
**Minhas sprints** (a entrada do item Sprint no menu):
- Um cartão por sprint de que a pessoa participa, com o nome, a semana atual, % entregue e
  atrasadas. Clica e entra no quadro.
- Para o gestor, as sprints **que ele gere** vêm primeiro, com o selo "Você é gestor".
- Quem tem `sprint.ver_secretaria` vê um bloco a mais, **"Da sua secretaria"**, com as sprints
  das unidades abaixo dele, só para ver.
- Quem participa de uma sprint só vai direto para o quadro dela.
- Quem pode criar vê o botão **"Criar sprint"**.

**Tela do gestor, em cada sprint** (aba "Acompanhar" dentro da sprint), em ordem de importância.
Junta a Visão geral, a Equipe e os Objetivos de hoje:
1. Resumo da semana: datas, quantos dias faltam, quanto do compromisso foi entregue, com a barra
   entregue / no prazo / atrasada.
2. **Precisa de atenção:** atrasadas, paradas há 7+ dias, sem responsável. Cada uma abre a tarefa.
3. **Por pessoa:** uma linha por participante com abertas, atrasadas e entregues na semana.
   Clicar abre o quadro filtrado por ela.
4. **Por tipo de atividade:** abertas e entregues em 90 dias (o "Objetivos" de hoje).
5. Entregas por semana (12 semanas) e agenda dos próximos 14 dias, embaixo.
6. Botão para o **Relatório** dessa sprint.

### 2.6 Relatório (por sprint)
Igual ao de hoje (período, pessoas, tipo, prévia e **planilha .xlsx** com abas Atividades e
Resumo), sem IA. Os **eixos do relatório** passam a ser os **tipos de atividade da sprint**,
cada um com o nome da seção (na Superintendência, os 7 eixos de hoje). O cabeçalho da planilha
leva o nome da sprint e da unidade dona. PDF fica para depois.

### 2.7 Configurar a sprint (gestor)
Nome; participantes (pôr, tirar, marcar gestor, "pode abrir a semana"); colunas (nome, cor,
ordem; marcar qual é a de "entregue" e qual é a de "ideias / depois", que é de cada pessoa e fica
sempre à vista); tipos de atividade (nome curto, cor e seção do relatório); **arquivar a sprint**
quando o projeto acabar (sai da lista, continua no histórico e no relatório). A **frente** de
hoje some como campo: na importação, a frente diferente de SMDEUI vai para as observações.

---

## 3. Banco (migration `0036_sprint.sql`, tabelas em `public`)

Mesmo motivo do Ponto e das Consultas: ficam em `public` com prefixo, sem schema próprio.

| Tabela | Conteúdo |
|---|---|
| `sprints` | id, nome, `secretaria_id` e `superintendencia_id` da unidade dona, `colunas` (jsonb: id, nome, cor, papel `ideias`/`normal`/`entregue`), `tipos` (jsonb: id, nome, cor, seção do relatório), `arquivada_em`, criada por/em |
| `sprint_participantes` | sprint, `profile_id`, `gestor` (sim/não), `abre_semana` (sim/não), adicionado por/em. Chave dupla: uma pessoa pode estar em várias sprints |
| `sprint_semanas` | sprint, início, fim, aberta por/em. A atual é a última |
| `sprint_tarefas` | sprint, título, `coluna` (id da coluna), prioridade, tipo, `responsaveis` (text[] de profiles), início, fim, `concluido_em`, `no_historico`, observações, texto, criada por/em, atualizada por/em, `id_antigo` (importação) |

Funções (security definer, conferem o acesso uma vez, como nas Consultas):
- `sprint_participo(sprint)`, `sprint_gestor(sprint)` (gestor da sprint ou Master),
  `sprint_posso_ver(sprint)` (participante, gestor, `sprint.ver_secretaria` acima da unidade
  dona, ou Master).
- `sprint_posso_criar()` — `gere_unidade` ou `sprint.gerir` na unidade, com o módulo ligado.
- `sprint_criar(nome, colunas, tipos, participantes, inicio, fim)` — cria a sprint, põe quem
  criou como gestor, os participantes e a primeira semana, numa transação.
- `sprint_abrir_semana(sprint, inicio, fim, arquivar)` — gestor ou `abre_semana`; se pedido,
  manda as concluídas para o Histórico na mesma transação.
- `sprint_arquivar_concluidas(sprint)` — gestor.
- `sprint_minhas()` — as sprints que a pessoa vê, com os números dos cartões (semana, %,
  atrasadas), numa chamada só.
- `sprint_buscar_pessoas(termo)` — nome, MASP, foto e unidade das pessoas ativas, para o gestor
  adicionar (sem CPF, e-mail ou telefone).

RLS ligada em tudo:
- **ler** sprint, participantes, semanas e tarefas: `sprint_posso_ver`.
- **tarefas:** inserir e editar = participante; excluir = quem criou ou gestor. Trigger carimba
  `atualizado_por/em` e acerta `concluido_em` ao entrar ou sair da coluna "entregue". Os
  responsáveis precisam ser participantes da sprint.
- **sprint e participantes:** só gestor (sempre fica pelo menos um gestor). Semanas só pelas
  funções.
- Idempotente (`if not exists`, `drop policy if exists`), roda duas vezes sem erro.
- O módulo `sprint` já está no catálogo (0031); continua `disponivel = false` até o piloto.
  Atualiza a descrição.

**Tempo real:** a CGA ainda não usa. Primeira versão: o quadro recarrega sozinho a cada 30 s e
ao voltar para a aba. Ligar o tempo real do Supabase fica como melhoria.

## 4. Trazer os dados da Superintendência
Script `scripts/sprint-importar.mjs`, rodado uma vez por banco (local agora; produção só quando
o Ramon mandar):
- Lê as tarefas, a ordem das colunas e as sprints do Supabase LVRS (chaves pelo `.env.local`,
  nunca em arquivo do repo) ou de um export JSON.
- Liga cada pessoa ao `profiles` da CGA **pelo e-mail**; quem não for achado sai numa lista
  para o Ramon resolver, e a tarefa entra sem aquele responsável.
- Cria a "Sprint da Superintendência" com o modelo Completo, os 7 tipos com as seções do
  relatório, as semanas antigas e os participantes atuais. **A equipe não começa do zero.**
- Gestores da sprint: os dois que o Ramon indicou, passados ao script pelo e-mail na hora de
  rodar (os nomes não ficam no repositório).
- Pode rodar de novo sem duplicar (usa o `id_antigo`).

A superinova-plataforma só é desligada depois do piloto (§10, Fase 3).

## 5. Telas e menu
| Rota | Tela | Quem |
|---|---|---|
| `/sprint` | **Minhas sprints** (cartões; com uma sprint só, vai direto para ela) e botão "Criar sprint" | participantes, quem pode criar, `ver_secretaria` |
| `/sprint/nova` | Criar sprint (3 passos) | quem pode criar |
| `/sprint/[id]` | Quadro (com "Minhas tarefas", filtro por pessoa, busca) | quem vê a sprint |
| `/sprint/[id]/lista` | Lista de tarefas e Histórico (aba) | quem vê a sprint |
| `/sprint/[id]/acompanhar` | Tela do gestor | gestor, `ver_secretaria`, Master |
| `/sprint/[id]/relatorio` | Relatório | gestor, `ver_secretaria`, Master |
| `/sprint/[id]/configurar` | Configurar e participantes | gestor |

Dentro da sprint, as telas são **abas no topo** (Quadro · Lista · Acompanhar · Relatório ·
Configurar, cada uma só para quem pode). No menu lateral fica um item só, **Sprint**, primeiro
do bloco "Ferramentas da equipe" (`app: "cga"`, `bloco: "ferramentas"`, `modulo: "sprint"`).
Início da CGA: cartão "Minhas tarefas da semana" (o §6 do `CGA.md` já prevê), se der tempo.

## 6. Etapas (branch `feat/sprint`, a partir da `master`, um commit por etapa)
1. **Banco:** `0036_sprint.sql` + funções, testada no Supabase local (do zero e duas vezes;
   participante, gestor, "pode abrir a semana", pessoa de outra secretaria, pessoa em duas
   sprints, `ver_secretaria`, quem não participa, módulo desligado).
2. **Minhas sprints e Criar sprint.**
3. **Quadro:** tarefa, mover (arrastar e botões), Histórico, abrir semana, Lista.
4. **Gestor:** Acompanhar, Relatório, Configurar e participantes.
5. **Importação** da Superintendência no banco local.
6. `tsc`, `eslint`, `next build`; teste no app local com os perfis de teste; desligar Docker e
   WSL; commit sem push.

## 7. Fora deste trabalho
- ~~Publicar, rodar a 0036 e a importação em produção, ligar o módulo na Superintendência.~~
  Feito em 10/12/2026 (PRs #1 e #2; ver §8).
- Tempo real, PDF do relatório, relatório quadrimestral redigido no modelo oficial.
- Desligar a superinova-plataforma.
- Os grupos de trabalho do núcleo (§5 do `CGA.md`): a Sprint resolve os participantes dela
  sozinha; se o núcleo ganhar grupos, a Sprint passa a poder usar um grupo pronto.

## 8. Notas da implementação (09–10/12/2026)

**Etapa 1 — banco (feita, commit d2956a5; rodada na produção pelo Ramon em 09/12, módulo ainda desligado).** `0036_sprint.sql`: tabelas `sprints`,
`sprint_participantes`, `sprint_semanas`, `sprint_tarefas`; funções `sprint_posso_criar()`,
`sprint_participo/gestor/abre_semana/acompanho/posso_ver(sid)`, `sprint_criar(...)`,
`sprint_abrir_semana(sid, inicio, fim, arquivar)`, `sprint_arquivar_concluidas(sid)`,
`sprint_minhas()` (cartões), `sprint_pessoas(sid)`, `sprint_buscar_pessoas(termo, so_minha_unidade)`.
Prioridade gravada em minúsculas sem acento (`urgente`, `alta`, `media`, `baixa`, `irrelevante`).
Colunas e tipos são jsonb na sprint; tarefa guarda o id da coluna. Participantes, colunas e
nome são editados direto na tabela (RLS só gestor); semanas só pelas funções.
Testada no banco local: do zero, rodando duas vezes e 40 checagens de permissão pela API
(criar, ver, outra secretaria, pessoa em duas sprints, acompanhar de cima, abrir semana,
último gestor, coluna com tarefa, excluir).

**Etapas 2 a 5 (feitas em 09/12, commits 9bcef17, e89111f, 63b8ef5, 574837a; sem push).**
- Menu: item `/sprint` com `modulo: "sprint"` + `semModuloSe` (participa de alguma sprint), em
  `lib/navigation.ts`, `lib/use-acesso-nav.ts` e `components/guarda-rota.tsx`.
- Dados em `lib/data/sprint.ts`; regras e datas em `lib/sprint/dominio.ts`; texto com links em
  `lib/sprint/texto.ts`; planilha .xlsx sem biblioteca em `lib/sprint/xlsx.ts`.
- Telas em `components/sprint/` (casca com abas, quadro, painel da tarefa, abrir semana, lista e
  histórico, acompanhar, relatório, configurar) e rotas em `app/(dashboard)/sprint/`.
- Arquivar a sprint trava a edição só na tela (a RLS não confere `arquivada_em`).
- Importação: `scripts/sprint-importar.mjs` (ver o cabeçalho). Testada no banco local com um export
  fictício: cria, roda de novo sem duplicar, `--atualizar` e recusa de banco não local. O LVRS só
  deixa ler logado: na hora de rodar, usar `LVRS_SERVICE_ROLE_KEY` ou o login de alguém da equipe
  (variáveis de ambiente). Quem participa e não é gestor entra sem "pode abrir a semana".

**Etapa 6:** `tsc`, `eslint` (só um aviso antigo em `comunicados-tab.tsx`) e `next build` passam.
Testado no app local (09/12) com os perfis de teste e a sprint trazida pelo script: Minhas sprints
(gestor vê "Que você gere" e "Da sua secretaria"), quadro, tarefa nova só com o título, mover pelo
botão, Acompanhar, Relatório (a planilha abre no Excel/openpyxl), Configurar e "Pode abrir a
semana". O participante de outra secretaria (sem o módulo ligado lá) acha o item Sprint no menu,
vê só Quadro e Lista e não vê "Criar sprint". No celular o quadro vira abas por coluna.

**Próximo (fora deste trabalho, §7):** push e PR, rodar a importação na produção com os e-mails dos
gestores e ligar o módulo na Superintendência.

**No ar (10/12/2026).** PR #1 (telas) e PR #2 (ajustes do script) na `master`. Importação feita na
produção: 633 tarefas (585 no Histórico), 5 participantes, 2 gestores; a fonte não tinha semanas,
então a sprint começou com a de 07 a 14/12. Quem saiu da Prefeitura ficou fora; as tarefas dessas
pessoas estão sem responsável, com o nome nas observações. O módulo está ligado só na
Superintendência de Inovação. Na mesma ocasião os logins passaram para o e-mail institucional;
estagiário entra sem MASP (CPF e e-mail da universidade).
