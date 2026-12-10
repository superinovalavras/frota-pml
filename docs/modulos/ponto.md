# Módulo Ponto — plano

> Decidido em 09/12/2026. Segue a "receita para um módulo novo" de `docs/CGA.md` §4.
> Vem **antes** de Leis e Diário. Piloto na Superintendência de Inovação.

## 1. O que é

Controle de horário **interno** das equipes (não substitui a folha de ponto oficial nem
alimenta a folha de pagamento por enquanto). Ferramenta com **nome e marca próprios** dentro da
CGA, como a Frota. A Superintendência liga o módulo por secretaria; o gestor configura para a
unidade dele.

## 2. Regras decididas

| Tema | Decisão |
|---|---|
| Batida | **Um clique registra a hora do servidor do sistema** (nunca do aparelho). A pessoa não digita horário. |
| Onde | Celular e computador. **Sem exigência de local** por enquanto (nada de geolocalização). |
| Clique sem querer | Botão **Desfazer** por 1 minuto depois da batida. Depois disso, só o gestor corrige. |
| Esqueceu de fechar | À meia-noite o ponto aberto fica **pendente**. No dia seguinte a pessoa vê o aviso e **só sinaliza** ("esqueci de fechar"). **Quem põe o horário é o gestor.** |
| Correções | **Só o gestor** (ou quem tiver `ponto.aprovar`) corrige ou inclui batidas, sempre com motivo. Tudo fica no histórico. |
| Banco de horas | Sim. Saldo visível para a pessoa e o gestor. Hora extra conta no saldo **depois que o gestor aprova**. |
| Viagem da Frota | Reserva concluída no horário de trabalho aparece como **serviço externo**. O trecho da viagem **fora da jornada conta sozinho como hora extra** (marcado "viagem", o gestor vê e pode revisar). |
| Relatórios | Na tela e em PDF: números em destaque + leitura dia a dia (§6). |
| Integração com RH/folha | Fora por enquanto. |

## 3. Experiência de uso

- **Chip na barra de cima** (ao lado do sino), em qualquer ferramenta da CGA: "Ponto aberto · 3h12",
  "Em intervalo · 0h40" ou "Ponto fechado". Clicar abre o menu: **Abrir ponto · Sair para o intervalo ·
  Voltar · Fechar o ponto**.
- **Aviso de entrada:** ao abrir a CGA sem ponto aberto no dia de trabalho, aparece "Você ainda não
  abriu o ponto hoje" com o botão **Abrir ponto agora** (um clique registra).
- **Volta do intervalo:** se a pessoa está em intervalo e volta à CGA, aparece **Voltar do intervalo**.
- **Saída:** a pessoa escolhe a hora do lembrete (padrão: fim da jornada configurada). Na hora, aviso
  na tela com **Fechar o ponto**.
- **Notificação do navegador:** os mesmos avisos aparecem fora da aba, se a pessoa autorizar.
  No celular funciona melhor com a CGA instalada como app (PWA). Ver etapa P5.
- **Ontem ficou aberto:** "Ontem você não fechou o ponto" + botão **Avisar o gestor**.
- **Telas:**
  - **Meu ponto:** hoje, semana, espelho do mês, saldo do banco de horas, pedidos que fiz.
  - **Equipe** (gestor): quem está com ponto aberto agora, pendências (esquecimentos, extras para
    aprovar), correções, atalho para o relatório.
  - **Configurar** (gestor): jornada da unidade, tolerância, quem é dispensado, banco de horas,
    horário padrão do lembrete.
  - **Relatórios** (§6).

## 4. Configuração pelo gestor (por unidade, vale para as de baixo, a de baixo pode sobrescrever)

- Jornada por dia da semana: entrada, saída, intervalo previsto; carga diária/semanal.
- Escalas diferentes por pessoa (ex.: estagiário 6h) — sobrescreve a da unidade.
- Tolerância de atraso (minutos).
- Quem é **dispensado** de bater ponto.
- Banco de horas ligado/desligado.
- Hora padrão do lembrete de saída.

## 5. Banco de dados (tabelas `ponto_*` em `public`)

> Na P1 trocamos o schema `ponto` por tabelas com prefixo em `public`: a API do Supabase só
> enxerga `public`, e um schema novo exigiria mexer na configuração da API em produção.
> Abaixo, leia `ponto.batidas` como `public.ponto_batidas`, e assim por diante.

| Tabela | Guarda |
|---|---|
| `ponto.jornadas` | jornada por unidade (secretaria, superintendência) e, opcional, por pessoa |
| `ponto.dispensas` | pessoas dispensadas |
| `ponto.batidas` | pessoa, tipo (`entrada`, `intervalo_inicio`, `intervalo_fim`, `saida`), hora (sempre `now()` do banco), origem (celular/computador), desfeita_em; `incluida_por` + `motivo` quando lançada pelo gestor |
| `ponto.pendencias` | "esqueci de fechar" e outros avisos da pessoa; status, quem resolveu |
| `ponto.extras` | minutos extras por dia, origem (`jornada` ou `viagem`), status (pendente/aprovada/recusada), quem decidiu |
| `ponto.preferencias` | hora do lembrete de saída da pessoa |
| `ponto.feriados` | feriados e pontos facultativos (Master) |
| `ponto.historico` | toda correção, inclusão, aprovação (só leitura, gravado por trigger) |

- Batida só por função (`bater_ponto(tipo)`, `desfazer_batida()`), nunca INSERT direto: a hora é do banco.
- RLS com as funções do núcleo: a pessoa vê o próprio; `pode('ponto.aprovar', unidade)` vê e corrige a unidade.
- Mudou de unidade ou foi desativada: segue as regras do núcleo (permissões caem; histórico fica).

## 6. Relatórios (tela e PDF)

- **Números em destaque:** horas trabalhadas, saldo do banco de horas, extras aprovadas (e quantas
  por viagem), atrasos, faltas, correções feitas pelo gestor.
- **Leitura dia a dia:** uma linha por dia com batidas, total, diferença para a jornada e
  observações (viagem, correção, falta, feriado).
- **Espelho mensal por pessoa (PDF)** com espaço para assinatura do servidor e da chefia.
- **Resumo da equipe** (gestor): mesmos números por pessoa, filtros por período e unidade.
- Reaproveitar o gerador de PDF dos Relatórios da Frota.

## 7. Permissões e pacotes

| Chave | Libera |
|---|---|
| `ponto.configurar` | jornada, dispensas, tolerância e banco de horas da unidade |
| `ponto.aprovar` | corrigir/incluir batidas, resolver pendências, aprovar extras |
| `ponto.relatorios` | relatórios da equipe |

- Bater ponto não é permissão: vale para quem está numa secretaria com o módulo ligado e não é dispensado.
- Pacote novo **Gestor de ponto** (as três). Responsável da unidade tem tudo, como no núcleo.

## 8. LGPD

- Sem localização nem foto. Guarda só hora, tipo e origem (celular/computador).
- Cada pessoa vê o próprio ponto; a equipe é vista por quem gere a unidade ou tem `ponto.*` nela.
- Prazo de guarda a definir com o RH.

## 9. Etapas

| Etapa | Entrega |
|---|---|
| **P1** | schema, catálogo (`modulos`, permissões, pacote), `bater_ponto`/`desfazer`, chip na barra, aviso de entrada/intervalo, tela Meu ponto (hoje) |
| **P2** | jornada e configuração do gestor, lembrete de saída, pendência "esqueci de fechar", correções do gestor, histórico |
| **P3** | banco de horas, extras com aprovação, viagem da Frota como serviço externo/extra |
| **P4** | relatórios na tela e PDF (espelho e resumo da equipe) |
| **P5** | notificações do navegador e CGA instalável no celular (PWA) |
| **Piloto** | Superintendência de Inovação; depois as outras secretarias |

## 10. Em aberto

- Feriados e pontos facultativos: quem cadastra (proposta: Master, com lista anual).
- O pacote **Líder** passa a incluir `ponto.aprovar` e `ponto.relatorios`?
- Quem é dispensado por padrão (ex.: secretários, comissionados)?
- Limite e prazo para compensar o banco de horas.
- Jornada de estagiários e escalas especiais.

## 11. Notas da P1 (feita em 09/12/2026, branch `feat/ponto`, sem publicar)

- **Banco:** `supabase/migrations/0033_ponto.sql` (idempotente). Módulo `ponto` entra com
  `disponivel = false`; chaves `ponto.configurar`, `ponto.aprovar`, `ponto.relatorios`; pacote
  **Gestor de ponto**. Tabela `public.ponto_batidas` (hora = `now()` do banco, dia no fuso de
  Lavras, lotação da pessoa gravada na batida). Funções `bater_ponto(tipo, origem)`,
  `desfazer_batida()` (só a última, só a própria, até 1 min) e `ponto_meu_dia()`.
- **Sequência:** entrada → (saída e volta do intervalo)* → fechar; depois de fechar pode abrir de novo
  no mesmo dia. Em intervalo não fecha (volta primeiro).
- **Quem vê:** a pessoa vê o próprio; quem tem `ponto.aprovar` ou `ponto.relatorios` na unidade
  (ou é responsável, ou Master) vê a equipe. Ninguém grava direto na tabela.
- **App:** marca `MARCAS.ponto` ("PONTO PML", escudo da Prefeitura até ter logo), ferramenta
  Ponto (`/ponto`) na barra; chip ao lado do sino; aviso "Você ainda não abriu o ponto hoje"
  (segunda a sexta, até a jornada da P2) e "Você está em intervalo"; tela Meu ponto (hoje).
  Com 3 ou mais ferramentas, a barra mostra só ícones em telas até 1280 px.
- **Ainda não:** o menu lateral dentro do Ponto continua o da Frota (o Ponto ganha menu próprio
  quando tiver Equipe e Configurar, na P2).
- **Para publicar (quando você mandar):** rodar a `0033` no SQL Editor (não muda nada, o módulo
  entra desligado) → publicar o código → no piloto, `update modulos set disponivel = true where
  id = 'ponto'` e ligar a secretaria do piloto (a da Superintendência de Inovação) em
  Configurações › Módulos. O módulo vale para a secretaria inteira.

## 12. Um endereço por ferramenta (09/12/2026)

- App e banco continuam um só. O endereço decide onde a pessoa cai (`lib/enderecos.ts`):
  `cga.lvrs.com.br` → Início, `frota.cga.lvrs.com.br` → Frota, `ponto.cga.lvrs.com.br` → Meu ponto.
  `frota-pml.vercel.app` continua levando à Frota, como hoje.
- Em `cga.lvrs.com.br` e nos subdomínios dele o login vale para todos (cookie em
  `.cga.lvrs.com.br`), isolado dos outros sites de `lvrs.com.br` (prêmio, ideias…).
  O `frota-pml.vercel.app` continua com login próprio.
- Para pôr no ar: os três endereços em Vercel › frota-pml › Settings › Domains (e o DNS
  de `lvrs.com.br`), e `https://cga.lvrs.com.br/**` e `https://*.cga.lvrs.com.br/**` em
  Supabase › Authentication › URL Configuration › Redirect URLs (para o "Esqueci minha senha").

## 13. Meu ponto com dados e jornada por pessoa (10/12/2026)

- **Banco:** `supabase/migrations/0038_ponto_jornada.sql`. Tabela `ponto_jornadas` (carga diária
  em minutos, de 1h a 12h; sem linha = **padrão de 8h**). Ajuste só por
  `ponto_definir_jornada(pessoa, carga_min)` (responsável pela unidade, `ponto.aprovar`,
  `ponto.configurar` ou Master; `null` volta ao padrão). `ponto_meu_periodo(de, ate)` devolve a
  jornada, o primeiro dia com batida e as batidas da pessoa (até 62 dias).
- **Meu ponto:** hoje numa linha do tempo (trabalhado, intervalo, agora, saída prevista
  tracejada) com Trabalhado, Falta e "Pode sair às"; um botão principal com o próximo passo;
  semana de segunda a sexta contra a meta, com total e saldo; espelho do mês (mais recente em
  cima) com entrada, intervalo, saída, total e saldo, falta e "não fechou" marcados e as batidas
  ao clicar no dia; aviso quando o último dia útil ficou aberto.
- **Regras das contas:** saldo do dia = trabalhado − jornada, só para dias fechados (hoje entra
  depois de fechar). Dia útil sem batida = falta, a partir do primeiro dia em que a pessoa bateu
  ponto. Dia que ficou aberto conta só até a última batida. Fim de semana com batida conta tudo
  como saldo. Feriados ainda não existem (entram como falta até a P2).
- **Jornadas** (`/ponto/jornadas`, menu do Ponto): lista as pessoas das unidades que a pessoa
  cuida, com a carga de 4h a 10h (meia em meia hora).
