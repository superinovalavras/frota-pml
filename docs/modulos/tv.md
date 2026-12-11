# Módulo TV — plano (versão enxuta)

> Combinado com o Ramon em 11/12/2026. Substitui a primeira versão (painéis centrais com
> pareamento), que fica para o futuro se houver muitas TVs. **Aprovado para construir.**

## 1. O que é

Uma página `cga.lvrs.com.br/tv` aberta no navegador da TV da secretaria. Mostra, em rodízio,
**Sprints e Frota** da equipe escolhida, para todos verem de longe. Só lê dados: não cria
cadastro, **sem migration**, sem tabela nova.

## 2. Como a TV entra

- Com uma **conta da TV**: um usuário comum da unidade, criado pelo Master, que participa
  (ou acompanha) das sprints que a TV vai mostrar. Vê só o que essa conta já vê (RLS de hoje).
- A sessão continua ativa porque a página relê os dados a cada minuto.
- Cortar o acesso de uma TV = desativar a conta ou trocar a senha dela.

## 3. Antes de ligar: "Montar esta TV"

Na primeira vez (ou pelo botão **Configurar**), a pessoa informa, em uma tela só:

1. **O que ver:** ☐ Sprints ☐ Frota (pelo menos um).
2. **De qual equipe:**
   - Sprints: lista das sprints que a conta vê, para marcar (uma ou mais).
   - Frota: de qual unidade são os carros (entre as que a conta vê).
3. **Detalhes:** tempo de cada tela (15, 25 ou 40 s; padrão 25) e nomes na tela
   (primeiro nome / sem nomes; padrão primeiro nome).
4. Botão **Ligar a TV**.

Fica guardado no navegador da TV (`localStorage`, chave versionada). Cada TV tem a sua.
O botão **Configurar** aparece no canto quando alguém mexe o mouse ou toca a tela.

## 4. Telas do rodízio

| Tela | Mostra |
|---|---|
| **Sprint – semana** | por sprint escolhida: período e dia, "18 de 30" entregues, barra entregue / no prazo / atrasado, o que vence hoje e amanhã. Até 3 lado a lado; mais que isso, alterna |
| **Sprint – evolução** | entregas por semana (12 semanas) e entregas por frente/tipo nos últimos 90 dias |
| **Sprint – entregues** | últimas concluídas (título, primeiro nome, frente, quando) |
| **Frota – hoje** | na rua agora (veículo, placa, destino, volta prevista), próximas saídas, carros livres |

Tela sem nada para mostrar é pulada. Faixa fixa no topo (unidade, data, hora, "atualizado há
X min" ou "sem conexão desde..."), rodapé com a tela atual, a próxima e a barra de tempo.

## 5. Regras

- Atraso só no total da equipe; nome de pessoa só em entregas e na frota (condutor).
- 1920×1080, sem rolagem, legível a 5 m (número de destaque ≥ 96 px, texto ≥ 28 px).
- Tema claro, identidade CGA v1; cada tela com o símbolo do módulo (Sprints, Frota).
- Recarrega às 4h, pede para a tela não apagar (Wake Lock), oferece tela cheia.

## 6. Construção

Uma etapa, branch `feat/tv` a partir da `master`. Reusa as leituras de `lib/data/` da Sprint
e da Frota (pelo cliente, com RLS). Protótipo visual em `docs/modulos/tv-prototipo/`
(publicado: https://claude.ai/artifact/FcwQrRjhqMusPt3rsDaEiU) — a tela "Hoje" e os avisos
saem; ficam as quatro acima.

## 7. Futuro (se houver muitas TVs)

Painéis guardados no banco por unidade, montados pelo computador, e TVs pareadas por código
com chave só de leitura. Aproveita as telas desta versão.

## 8. Construído (11/12/2026)

- `app/tv/page.tsx` → `components/tv/` (montar, painel, telas, CSS do palco) e `lib/tv/`
  (config no `localStorage` `cga.tv.v1`; cálculos com as regras do cartão da sprint).
- Frota lê só as reservas do dia (`listarAgendamentosDoDia`), não a lista inteira.
- Quem abre `/tv` sem login cai em `/login?volta=tv` e volta para a TV depois de entrar.
- Uma sprint só: números à esquerda e "Vencem hoje e amanhã" à direita. Botões
  **Tela cheia** e **Configurar** aparecem ao mexer o mouse, acima do rodapé.
