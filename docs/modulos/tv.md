# Módulo TV (painéis) — plano

> Conversado com o Ramon em 11/12/2026. Segue a "receita para um módulo novo" de `docs/CGA.md` §4.
> **Situação:** plano para aprovação, com protótipo visual. Nada de código até ele aprovar.

**Palavras:** **painel** é o que aparece numa TV: um nome, a unidade dona e uma lista de
**telas** que passam em rodízio. **Tela** é um bloco de um módulo (Sprint, Frota, Avisos...)
com as suas opções e o seu tempo. Uma **TV** é um aparelho pareado com um painel.

---

## 1. O que é

As secretarias têm TVs no alto, visíveis para a equipe toda. O painel mostra, de longe e sem
ninguém mexer, **o que tem para hoje** e **como a equipe está indo**, puxando dados que a CGA já
tem. Não cria cadastro novo: só lê.

- Cada secretaria (ou unidade abaixo dela) monta **quantos painéis quiser**, cada um com as
  suas telas. Ex.: "Recepção da Superintendência", "Garagem", "Sala da SUBPRU".
- **Várias TVs** podem abrir o mesmo painel, em lugares diferentes.
- Uma tela de Sprint pode mostrar **uma sprint ou várias** (lado a lado, até 3).

## 2. Regras decididas

1. **Rodízio de telas**, com faixa fixa no topo (nome do painel, hora, data, "atualizado há
   X min") e rodapé com a tela atual, a próxima e a barrinha do tempo que falta.
2. Tempo por tela de 15 s a 60 s (padrão 25 s). Tela sem nada para mostrar é **pulada**.
3. **Não é ranking nem vigilância:** atraso aparece só no total da equipe; nome de pessoa só
   em coisa boa (entregas). Detalhe por pessoa continua na aba "Acompanhar" da Sprint.
4. **Ponto fica de fora** no começo. Se entrar, só a contagem ("9 na casa hoje").
5. **Nomes na tela:** primeiro nome, ou só a frente/área. Configurável por painel; padrão
   **primeiro nome** (dentro do prédio), com a opção "sem nomes" para TV em área de visitante
   (Orientação 001/2026/CTTC).
6. Feito para **1920×1080, sem rolagem, legível a 5 m**: número de destaque ≥ 96 px, texto de
   lista ≥ 32 px, nada menor que 24 px. Tema **claro** (identidade CGA v1); escuro só se o
   gestor escolher.
7. Marca: o painel é da casa (CGA). Cada tela leva o **símbolo e o nome do módulo** de onde vêm
   os dados (Sprints, Frota), como no menu.

## 3. Telas (catálogo)

| Tela | Mostra | Opções |
|---|---|---|
| **Hoje** | data, prazos que vencem hoje/amanhã, carros do dia, aviso mais recente | quais módulos entram |
| **Sprint – semana** | semana X de Y, barra do compromisso (entregue / no prazo / atrasado), "18 de 30", vence hoje e amanhã | sprints (1 a 3) |
| **Sprint – evolução** | entregas por semana (12 semanas), entregas por tipo de atividade no período | sprint, período (90 dias / quadrimestre) |
| **Sprint – entregues** | últimas concluídas, com primeiro nome e frente | sprints, quantos dias |
| **Frota – hoje** | em viagem agora (veículo, destino, volta prevista), próximas saídas, carros livres | unidade (padrão: a do painel) |
| **Avisos** | comunicados ativos da unidade | quantos |
| **Agenda** | prazos e eventos dos próximos 7 dias | sprints e módulos |

Módulos novos (Leis e Diário, Consultas, Ponto) ganham telas depois, cada um no seu arquivo,
sem mexer no motor do rodízio.

## 4. Quem faz o quê

| Quem | O que faz |
|---|---|
| Gestor com `tv.gerenciar` na unidade | cria, edita e apaga painéis da unidade (e das de baixo); pareia e desliga TVs |
| Qualquer pessoa logada com acesso à unidade | abre o painel no próprio computador (`/tv/<painel>`), só vendo |
| TV pareada | vê só aquele painel, sem login de pessoa |

Ao montar a tela, o gestor **só escolhe sprints e dados que ele mesmo vê** (sprints da unidade
dele e das de baixo). O servidor confere isso ao salvar e **de novo a cada leitura da TV**, para
um painel nunca mostrar dados de outra secretaria, mesmo se a sprint mudar de dono depois.

## 5. Como a TV entra (pareamento)

1. Na TV, abrir `cga.lvrs.com.br/tv`. Aparece um **código de 6 letras** grande ("K7M-Q2P").
2. No computador, o gestor vai em **TV › Painéis › [painel] › Ligar uma TV**, digita o código e
   dá um nome ao aparelho ("TV da recepção").
3. A TV passa a mostrar o painel. Guarda uma **chave longa só de leitura** (no aparelho, nunca no
   endereço). O código vale 10 minutos e uma vez só.
4. **Desligar** uma TV na lista corta na hora a chave dela, sem afetar as outras.
5. A lista mostra cada TV com "visto há 1 min"; TV sem sinal há 30 min ganha aviso.

A chave da TV não é login de pessoa: só chama uma rota do servidor que devolve **os dados já
prontos do painel** (contas, listas curtas), nunca acesso às tabelas.

## 6. Robustez

- Relê os dados a cada 60 s; relógio a cada segundo. Sem internet, continua com o último dado e
  mostra "sem conexão desde 14:32" no topo.
- Recarrega a página às 4h (pega versão nova do site e limpa memória).
- Pede para a tela **não apagar** (Wake Lock) e oferece "Tela cheia" no primeiro toque.
- Aparelho recomendado: notebook velho no HDMI, mini PC ou Chromecast com Google TV com
  navegador em tela cheia. Navegador de Smart TV só se testado antes.

## 7. Banco (tabelas `tv_*` em `public`)

```
tv_paineis      id, nome, secretaria_id, superintendencia_id, tema, nomes ('primeiro'|'nenhum'),
                segundos_padrao, ativo, criado_por, criado_em
tv_telas        id, painel_id, ordem, tipo ('hoje'|'sprint_semana'|...), opcoes jsonb,
                segundos (null = padrão), ativa
tv_aparelhos    id, painel_id, nome, chave_hash, visto_em, criado_por, criado_em, desligado_em
tv_pareamentos  codigo, chave_hash, expira_em, usado_em      -- códigos de 10 min
```

- `opcoes` guarda o que cada tipo precisa (ex.: `{"sprints": [uuid, uuid]}`).
- RLS: ler e escrever painéis só com `pode('tv.gerenciar', secretaria_id, superintendencia_id)`.
  As TVs não usam RLS: a rota do servidor confere a chave (hash) e monta os dados com as
  mesmas regras de unidade.
- Permissão nova no catálogo: `tv.gerenciar` ("Montar painéis de TV"), no pacote de gestor.

## 8. Telas e menu

- Item **TV** na casa (Configurações da unidade, para quem tem `tv.gerenciar`): lista de
  painéis, editor (lista de telas que arrasta para ordenar, opções de cada uma, prévia ao lado)
  e lista de TVs ligadas.
- `/tv` (sem login): código de pareamento, ou o painel se a TV já está pareada.
- `/tv/<painel>` (logado): o painel no navegador da pessoa.

## 9. Etapas (branch `feat/tv`, a partir da `master`, um commit por etapa)

1. **T1** — migration `tv_*`, permissão, rota de dados do painel e motor do rodízio com as
   telas de Sprint e a Hoje (só para logados, `/tv/<painel>`).
2. **T2** — pareamento e lista de TVs.
3. **T3** — editor de painéis com prévia.
4. **T4** — telas da Frota e dos Avisos.
5. **T5** — Agenda; depois, telas dos outros módulos.

## 10. Em aberto

- Aparelho que vai ficar em cada TV (muda o quanto testar o navegador da Smart TV).
- Se a Frota quer uma TV própria na garagem já na primeira leva (aí T4 sobe para T2).

## 11. Protótipo

`docs/modulos/tv-prototipo/index.html`: abre no navegador em tela cheia (F11) e roda 4 telas com
dados de exemplo. Serve para ver o tamanho das letras na TV de verdade.
