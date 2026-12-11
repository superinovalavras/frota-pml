# Módulo Consultas (Sala Mineira) — plano

Traz para a CGA a página "Consultas da Sala Mineira" (`sites/redesim-consulta`), hoje um
arquivo HTML único que circula numa pasta compartilhada. Segue a receita do `docs/CGA.md` §4
e o desenho de casa e apps do §6.1.

## 1. O que a página faz hoje

- **Zoneamento (CEP × atividade):** a pessoa digita o CEP do imóvel e um ou mais CNAEs (pelo
  código em qualquer formato, SINAL ou IBGE, colando vários de uma vez, ou pelo nome da
  atividade). A página responde **Pode deferir**, **Não pode deferir** ou **Peça orientação**
  (atividade fora da tabela), com o selo de cada atividade, e deixa copiar o resumo e imprimir.
  Regra: se o CEP passa por mais de uma zona, basta a atividade ser permitida em uma delas.
- **Cadastro × CEP:** pelo número do cadastro imobiliário devolve o CEP (aceita vários de uma
  vez); pelo CEP devolve todos os cadastros. Os dois mostram a zona e levam à consulta acima.
- **Atualizar dados:** a pessoa envia as planilhas novas (Zona × CEP, Zona × CNAE,
  Cadastros × CEP, Nomes das zonas; .xlsx ou .csv). A página reconhece cada uma pelas colunas,
  mostra o que muda e baixa um HTML novo, que alguém precisa trocar na pasta à mão.

Dados: 16 zonas, ~3 mil linhas Zona × CEP, ~4,2 mil Zona × CNAE, 1.332 descrições de CNAE
(IBGE) e ~62 mil cadastros × CEP. **Nenhum dado pessoal**: só número de cadastro, CEP,
logradouro e códigos.

## 2. Decisões

### Ferramenta de equipe, dentro da casa (mudou em 09/12/2026)
Primeiro entrou como app à parte (barra de cima, `consultas.cga.lvrs.com.br`). O Ramon decidiu
que é uma **ferramenta de equipe**: fica no **menu lateral da CGA**, no bloco
**"Ferramentas da equipe"**, e só aparece para a unidade com o módulo ligado
(a Sala Mineira, dentro do Desenvolvimento Econômico; migration 0035, módulo por unidade).

| O quê | Onde |
|---|---|
| Menu | `lib/navigation.ts`: itens com `app: "cga"`, `bloco: "ferramentas"`, `modulo: "consultas"` — um item só, **Zoneamento**; `/consultas/atualizar` fica como item `oculto` (fora do menu, só para a guarda de rota) |
| Rotas | `/consultas` com abas (`?aba=zoneamento`, `cadastro`, `atividades`; `?cep=` abre o Zoneamento com o CEP), `/consultas/atualizar`; `/consultas/cadastro` redireciona para `?aba=cadastro` |
| Sem | marca, ferramenta na barra de cima e endereço próprio |

Outras equipes vão ganhar ferramentas assim: módulo no banco, itens com `bloco: "ferramentas"`
e `modulo`, e o Master liga na unidade.

### Módulo e permissões
- Módulo **`consultas`** ("Consultas da Sala Mineira"), **desligado** (`disponivel = false`)
  até o piloto. Liga por secretaria, como os outros.
- **Consultar não é permissão:** quem está numa secretaria com o módulo ligado consulta (como
  bater ponto). O Master vê sempre.
- Uma permissão: **`consultas.atualizar`** — "Atualizar as tabelas das consultas" (trocar as
  planilhas). Sem pacote novo: dá-se avulsa a quem cuida das planilhas; o responsável da
  unidade tem, como no núcleo.

### Banco (tabelas `consultas_*` em `public`, mesmo motivo do Ponto)
| Tabela | Conteúdo |
|---|---|
| `consultas_zonas` | código, nome, análise manual (sim/não), ordem |
| `consultas_cnaes` | código (7 dígitos), descrição oficial IBGE |
| `consultas_zona_cnae` | zona × CNAE (chave dupla) |
| `consultas_zona_cep` | CEP × zona × logradouro |
| `consultas_cadastro_cep` | número do cadastro × CEP |
| `consultas_bases` | uma linha por base: data dos dados, quando e quem trocou, quantas linhas |

- RLS ligado em todas. **Só leitura** para `authenticated`, e só se o módulo está pronto e
  ligado na secretaria da pessoa (ou se é Master). Ninguém grava direto.
- Gravar só pela função `consultas_trocar(base, linhas)` (security definer), que confere
  `consultas.atualizar`, troca a base inteira numa transação e anota em `consultas_bases`.
- Migration `0034_consultas.sql`, idempotente.

### Como os dados entram e são atualizados
- **Carga inicial:** script `scripts/consultas-carga.mjs` lê os CSVs de
  `sites/redesim-consulta/dados` (a pasta é argumento; os CSVs não são copiados para o repo) e
  grava pelo banco com a chave de serviço do `.env.local`. Roda uma vez por banco (local agora;
  produção só quando o Ramon mandar).
- **Dia a dia:** a tela **Atualizar dados** do app faz o que a página faz hoje (envia .xlsx ou
  .csv, reconhece a planilha, mostra o que muda), mas em vez de baixar um HTML, grava no banco
  com `consultas_trocar`. Todos passam a ver na hora; acaba a troca de arquivo na pasta.
- As descrições de CNAE (IBGE) só mudam pelo script, como hoje.

### Tela
- Mesma utilidade e mesmos textos da página atual (veredito, selos, copiar resumo, imprimir,
  colar vários CNAEs, busca por palavra sem acento, cadastro em lote, "Ver zoneamento").
- Zonas, CEPs e CNAEs (~200 KB) carregam uma vez e a busca roda no navegador, rápida como hoje.
  Cadastros (62 mil) são buscados no banco, sob pedido.
- Feita com a skill `impeccable`, visual da PML, letra grande e frases curtas (público com
  pouca prática).

## 3. Etapas (branch `feat/consultas`, a partir da `master`)
1. Migration 0034 + script de carga, testados no banco local (do zero e rodando duas vezes).
2. App, marca, endereço e as telas Zoneamento e Cadastro × CEP.
3. Tela Atualizar dados.
4. `tsc`, `eslint`, `next build` e teste no app local com perfil de teste. Commit sem push.

## 4. Fora deste trabalho
- Publicar, rodar a migration e a carga em produção e ligar o módulo para a secretaria.
- Aposentar o HTML da pasta compartilhada (depois do piloto).

## 5. Notas da implementação (09/12/2026, branch `feat/consultas`, sem publicar)

- **Banco (`0034_consultas.sql`):** tabelas, `consultas_liberado()`, `consultas_pode_atualizar()`,
  leitura por `consultas_tabelas()` (tudo numa chamada, ~230 KB),
  `consultas_cadastros(numeros)`, `consultas_cadastros_do_cep(cep)`,
  `consultas_cadastros_todos()` (só para quem atualiza) e `consultas_trocar(base, linhas, dados_de)`.
  As funções de leitura checam o acesso uma vez no começo; a RLS linha a linha, com
  subconsultas, estourava o tempo limite da API (8 s) para gestores.
  A troca dos 62 mil cadastros grava só a diferença (1,7 a 2,8 s no banco local).
- **Telas (12/2026):** `/consultas` junta tudo em abas (`components/consultas/consultas-screen.tsx`):
  Zoneamento, Cadastro × CEP e Atividades por zona (zona → CNAEs permitidos, com filtro). As
  três têm "Baixar PDF" (jsPDF sob demanda, `baixarPdf` de `lib/relatorio-arquivo.ts`). O botão
  "Atualizar dados" fica no alto, só para Master ou quem tem `consultas.atualizar`, e abre
  `/consultas/atualizar`. Antes eram três itens no menu. A lógica
  da página antiga está em `lib/consultas/regras.ts` (consulta) e `lib/consultas/planilhas.ts`
  (ler .xlsx/.csv e comparar).
- **Menu:** `navItemDaRota` agora escolhe o prefixo mais longo (assim `/consultas/cadastro` não
  cai em `/consultas`) e o menu lateral marca como ativo só esse item.
- **Testado no banco local:** migration do zero e rodada de novo por cima (vazia e com dados),
  carga duas vezes, permissões pela API (Master; servidor e gestor com o módulo ligado e
  desligado; outra secretaria; permissão avulsa; gravação direta recusada) e as três telas
  com os perfis servidor e gestor.sec. Os números batem com a página antiga
  (1.930 CEPs, 1.332 CNAEs, 62.350 cadastros).

### Para pôr no ar (só quando o Ramon mandar)
1. Rodar `supabase/migrations/0034_consultas.sql` no SQL Editor da produção.
2. Rodar a carga: `node scripts/consultas-carga.mjs <pasta dos CSVs> --producao`.
3. Publicar o código (merge na `master`).
4. Marcar o módulo como disponível (SQL) e, em Configurações › Módulos, ligar só na unidade Sala Mineira.
5. Dar `consultas.atualizar` a quem cuida das planilhas.
