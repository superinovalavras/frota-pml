# Módulo Sprint — plano

Traz para a CGA a Sprint que hoje roda em `superinova-plataforma.vercel.app`
(código em `sites/superinova-plataforma`). Lá ela serve só a uma equipe, a da Superintendência
de Inovação. Aqui **cada unidade pode ter a sua**. Segue a receita do `docs/CGA.md` §4 e o
desenho de casa e apps do §6.1. Fase 3 do `docs/CGA.md` §10.

**Situação:** plano para aprovação. Nada de código até o Ramon aprovar.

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
- **Gestor** passa a ser o **responsável pela unidade** (`gere_unidade`) ou quem tem
  `sprint.gerir`. Acaba o papel próprio.
- O que é **só da Superintendência** (os 7 OKRs, as frentes, os eixos do relatório) vira
  **configuração de cada quadro**.

---

## 2. Decisões

### 2.1 Onde mora — **pergunta para o Ramon**
| Opção | Como fica |
|---|---|
| **A. Ferramenta de equipe** (recomendada) | item **Sprint** no bloco "Ferramentas da equipe" do menu da CGA, só para quem tem o módulo ligado (na secretaria ou só na unidade, como as Consultas). Liga-se equipe por equipe: começa na Superintendência e cresce sem susto |
| B. Item fixo da casa | aparece para todos os servidores da CGA, como Equipe e Avisos. Quem não tem quadro vê uma tela vazia "Sua equipe ainda não tem sprint" |

Recomendo **A**: o piloto é uma equipe só, a ligação por unidade já existe (0035) e quem não
usa não vê nada. Se a Sprint pegar na Prefeitura toda, passar para B é trocar o bloco do item.
Em nenhuma das duas tem barra de cima nem endereço próprio (não é app com marca).

### 2.2 Um quadro por unidade
- Cada **unidade** (secretaria inteira ou um nó da árvore `superintendencias`) pode ter **um
  quadro**. O quadro tem as sprints dele, uma depois da outra.
- **Quem está na equipe do quadro:** as pessoas ativas **lotadas na unidade**. Quem está numa
  unidade de baixo **sem quadro próprio** entra no quadro mais próximo acima. Assim ninguém fica
  em dois quadros, e um setor pode ganhar o seu depois sem mexer no de cima.
- **Pessoas extras:** o supervisor pode **adicionar alguém de fora** (estagiário lotado em outro
  lugar, colega de outra secretaria buscado por nome ou MASP). A pessoa extra vê só esse quadro.
- A **sprint compartilhada entre secretarias** do §5 fica para depois, com os grupos de
  trabalho do núcleo. As pessoas extras já resolvem o caso mais comum.

### 2.3 Quem faz o quê
| Quem | Pode |
|---|---|
| **Membro da equipe** (lotado ou extra) | ver o quadro, criar, editar, mover e concluir tarefas (todos editam, como hoje). Excluir só a tarefa que criou |
| **Supervisor** = responsável pela unidade (`gere_unidade`) ou quem tem `sprint.gerir` ali | tudo acima + criar o quadro, configurar (colunas, tipos de atividade, pessoas extras), abrir e encerrar a sprint, mandar concluídas para o Histórico, excluir qualquer tarefa, ver **Acompanhar** e **Relatório** |
| Quem tem `sprint.ver_secretaria` | ver, só lendo, o **Painel das equipes**: os quadros da unidade dele e de todas abaixo |
| **Master** | tudo |

- **Abrir a sprint:** hoje qualquer membro abre. Proposta: o supervisor abre, e cada quadro tem
  a opção **"A equipe também pode abrir a sprint"** (ligada na Superintendência, para continuar
  como está; desligada por padrão nas outras).
- O módulo precisa estar **ligado** para a unidade da pessoa (`modulo_ligado_unidade`). A
  pessoa extra de outra unidade entra pelo vínculo com o quadro.
- As permissões `sprint.gerir` e `sprint.ver_secretaria` e o pacote Líder **já existem** (0031).
  Não precisa de permissão nova.

### 2.4 Feito para quem usa pouco o computador
O que mais pesa na tela:

1. **Criar a sprint é um passo a passo de 3 telas**, com botões grandes:
   1. "Como vão se chamar as colunas?" — escolher um modelo pronto:
      **Simples** (A fazer · Fazendo · Pronto) ou **Completo** (o da Superintendência hoje).
      Dá para mudar depois.
   2. "Quem está na equipe?" — a lista já vem preenchida com quem está lotado; só confere e,
      se quiser, adiciona alguém.
   3. "Quando começa e quando termina?" — já vem de segunda a segunda; mostra a frase
      "Sprint de 14 a 21 de outubro, 8 dias".
2. **Mover sem arrastar:** no cartão aberto, botões grandes com o nome de cada coluna
   ("Mover para: Fazendo"). Arrastar continua valendo para quem sabe. No celular, o quadro vira
   **abas por coluna** em vez de rolar de lado.
3. **Tarefa nova pede só o título.** O resto já vem preenchido: responsável = eu, coluna = a
   primeira, prazo = próxima segunda (pedido da equipe). Prioridade, tipo, observações e
   texto ficam em **"Mais detalhes"**, fechado.
4. **"Minhas tarefas"** em cima do quadro: um botão que mostra só as minhas (o filtro por pessoa
   continua, com as fotos da equipe).
5. **Frases, não siglas:** "3 tarefas atrasadas", "A sprint termina na segunda, dia 21",
   "Esta tarefa venceu há 2 dias". Status com cor **e** texto, nunca só cor.
6. **Confirmar antes do que não volta** (excluir, mandar para o Histórico, encerrar sprint),
   com o diálogo de confirmação que a CGA já tem.
7. Texto da tarefa: caixa de texto simples; links viram clicáveis sozinhos. Sem marcação
   (`**negrito**`), que confunde. O que já veio com marcação aparece formatado.
8. Letra grande, Outfit, azul #2039EF, o tema da CGA (claro, com o escuro do seletor que ela já
   tem). Feito com a skill `impeccable`. Testar com alguém de fora da Superintendência antes de
   ligar para outra equipe (§6).

### 2.5 Acompanhar (o supervisor)
Uma tela só, **Acompanhar a equipe**, que junta a Visão geral, a Equipe e os Objetivos de hoje,
em ordem de importância:
1. **Frase do dia:** "Sprint de 14 a 21 de outubro · faltam 3 dias · 12 de 20 entregues (60%)",
   com a barra entregue / no prazo / atrasada.
2. **Precisa de atenção:** atrasadas, paradas há 7+ dias, sem responsável. Cada uma abre a
   tarefa.
3. **Por pessoa:** uma linha por pessoa com abertas, atrasadas e entregues na sprint. Clicar
   abre o quadro filtrado por ela.
4. **Por tipo de atividade:** abertas e entregues em 90 dias (o "Objetivos" de hoje).
5. Entregas por semana (12 semanas), embaixo.

**Painel das equipes** (quem tem `sprint.ver_secretaria`, ex.: o secretário): um cartão por
quadro da unidade e abaixo, com a sprint atual, % entregue e atrasadas. Clicar abre o quadro
só para ver. É o "painel da secretaria" do §5.

### 2.6 Relatório
Igual ao de hoje (período, pessoas, tipo, prévia e **planilha .xlsx** com abas Atividades e
Resumo), sem IA. Os **eixos do relatório** passam a ser os **tipos de atividade do quadro**,
cada um com o nome da seção (na Superintendência, os 7 eixos de hoje). O cabeçalho da planilha
leva o nome da unidade. PDF fica para depois.

### 2.7 Configurar o quadro (supervisor)
Nome do quadro; colunas (nome, cor, ordem; marcar qual é a de "entregue" e qual é a de "ideias /
depois", que é de cada pessoa e fica sempre à vista); tipos de atividade (nome curto, cor e
seção do relatório); pessoas extras; "a equipe também pode abrir a sprint". A **frente** de hoje
some como campo: na Superintendência vira tipo de atividade se a equipe quiser, senão vai para
as observações na importação.

---

## 3. Banco (migration `0036_sprint.sql`, tabelas `sprint_*` em `public`)

Mesmo motivo do Ponto e das Consultas: ficam em `public` com prefixo, sem schema próprio.

| Tabela | Conteúdo |
|---|---|
| `sprint_quadros` | id, `secretaria_id`, `superintendencia_id` (nulo = secretaria inteira; único por unidade), nome, `colunas` (jsonb: id, nome, cor, papel `ideias`/`normal`/`entregue`), `tipos` (jsonb: id, nome, cor, seção do relatório), `equipe_abre_sprint`, criado por/em |
| `sprint_membros` | pessoas extras: quadro, `profile_id`, adicionada por/em |
| `sprint_ciclos` | as sprints: quadro, início, fim, aberta por/em, encerrada em. A atual é a última |
| `sprint_tarefas` | quadro, título, `coluna` (id da coluna), prioridade, tipo, `responsaveis` (text[] de profiles), início, fim, `concluido_em`, `no_historico`, observações, texto, criada por/em, atualizada por/em |

Funções (security definer, conferem o acesso uma vez, como nas Consultas):
- `sprint_quadro_da_pessoa(pid)` — o quadro dela: o da unidade, ou o mais próximo acima, ou
  o de que ela é extra.
- `sprint_sou_membro(quadro)`, `sprint_supervisor(quadro)` (`gere_unidade` ou
  `pode('sprint.gerir', sec, sup)` ou Master), `sprint_posso_ver(quadro)` (membro, supervisor
  ou `sprint.ver_secretaria` acima).
- `sprint_abrir(quadro, inicio, fim, arquivar)` — abre a sprint e, se pedido, manda as
  concluídas para o Histórico numa transação.
- `sprint_arquivar(quadro)` — manda as concluídas para o Histórico.
- `sprint_equipe(quadro)` — pessoas da equipe (nome, foto, cargo), sem dados sensíveis.

RLS ligada em tudo:
- **ler** quadro, ciclos e tarefas: `sprint_posso_ver`; módulo `sprint` disponível e ligado
  para a unidade do quadro.
- **tarefas:** inserir e editar = membro ou supervisor; excluir = quem criou ou supervisor.
  Trigger carimba `atualizado_por/em` e acerta `concluido_em` ao entrar ou sair da coluna
  "entregue".
- **quadros, membros, configurações:** só supervisor. Ciclos só pelas funções.
- Idempotente (`if not exists`, `drop policy if exists`), roda duas vezes sem erro.
- Registro no catálogo: o módulo `sprint` já existe (0031), continua `disponivel = false` até
  o piloto. Atualiza a descrição.

**Tempo real:** a CGA ainda não usa. Primeira versão: o quadro recarrega sozinho a cada 30 s e
ao voltar para a aba. Ligar o tempo real do Supabase fica como melhoria.

## 4. Trazer os dados da Superintendência
Script `scripts/sprint-importar.mjs`, rodado uma vez por banco (local agora; produção só quando
o Ramon mandar):
- Lê as tarefas, a ordem das colunas e as sprints do Supabase LVRS (chaves pelo `.env.local`,
  nunca em arquivo do repo) ou de um export JSON.
- Liga cada pessoa ao `profiles` da CGA **pelo e-mail**; quem não for achado sai numa lista
  para o Ramon resolver, e a tarefa entra sem aquele responsável.
- Cria o quadro da Superintendência com o modelo Completo, os 7 tipos com as seções do
  relatório e as sprints antigas. Frente diferente de SMDEUI vai para as observações.
- Pode rodar de novo sem duplicar (guarda o id antigo).

A superinova-plataforma só é desligada depois do piloto (§10, Fase 3).

## 5. Telas e menu
| Rota | Tela | Quem |
|---|---|---|
| `/sprint` | Quadro da sprint (com "Minhas tarefas", filtro por pessoa, busca). Se a equipe ainda não tem quadro: supervisor vê **"Criar a sprint da equipe"**; membro vê "Sua equipe ainda não tem sprint. Fale com o responsável." | equipe |
| `/sprint/lista` | Lista de tarefas e Histórico (aba) | equipe |
| `/sprint/acompanhar` | Acompanhar a equipe | supervisor |
| `/sprint/relatorio` | Relatório | supervisor |
| `/sprint/configurar` | Configurar o quadro | supervisor |
| `/sprint/equipes` | Painel das equipes | `sprint.ver_secretaria` |

Menu (`lib/navigation.ts`, `app: "cga"`, `bloco: "ferramentas"`, `modulo: "sprint"`): **Sprint**,
**Acompanhar**, **Relatório**, **Painel das equipes** (cada um só para quem pode). Configurar
fica num botão dentro do quadro. "Por pessoa" de hoje vira o filtro por pessoa do quadro.
Início da CGA: cartão "Minhas tarefas da semana" (o §6 já prevê).

## 6. Etapas (branch `feat/sprint`, a partir da `master`, um commit por etapa)
1. **Banco:** `0036_sprint.sql` + funções, testada no Supabase local (do zero e duas vezes;
   membro, extra, supervisor, `ver_secretaria`, outra unidade, módulo desligado).
2. **Quadro:** criar a sprint (passo a passo), quadro, tarefa, mover, Histórico, abrir sprint.
3. **Supervisor:** Acompanhar, Configurar, Relatório, Painel das equipes.
4. **Importação** da Superintendência no banco local.
5. `tsc`, `eslint`, `next build`; teste no app local com os perfis de teste; desligar Docker e
   WSL; commit sem push.

## 7. Fora deste trabalho
- Publicar, rodar a 0036 e a importação em produção, ligar o módulo na Superintendência.
- Sprint compartilhada entre secretarias (depende dos grupos de trabalho do núcleo).
- Tempo real, PDF do relatório, relatório quadrimestral redigido no modelo oficial.
- Desligar a superinova-plataforma.

## 8. Para o Ramon decidir
1. **Onde mora:** ferramenta de equipe (A, recomendada) ou item fixo da casa (B)? (§2.1)
2. **Quem abre a sprint:** o supervisor, com a opção de deixar a equipe abrir (proposta), ou
   qualquer membro, como hoje? (§2.3)
3. **Excluir tarefa:** quem criou e o supervisor (proposta), ou todos, como hoje? (§2.3)
