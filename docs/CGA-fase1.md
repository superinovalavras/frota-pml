# CGA — Plano da Fase 1 (Núcleo)

> Proposta de 09/12/2026, para aprovação. Complementa `docs/CGA.md` (§3, §4 e §10).
> Regra de ouro: **a frota continua igual para quem usa** durante toda a fase.

## 1. O que a frota já tem e vira núcleo

| Peça de hoje | Fica | Muda | Observação |
|---|---|---|---|
| `profiles` (nome, CPF, MASP, e-mail, cargo, telefone, foto, lotação, `ativo`, `master`) | sim | não agora | é o cadastro central da pessoa |
| `profiles.cnh_*` e a função "Motorista" | sim, por enquanto | sai na Fase 6 | dado só da Frota; mover agora mexeria em reservas, motoristas e relatórios |
| `secretarias` + `superintendencias` (árvore de níveis livres) | sim | não | é a estrutura do núcleo |
| `unidade_responsaveis` | sim | não | "Responsável de unidade"; o responsável pela **secretaria inteira** passa a ser o **Administrador da secretaria** |
| `permissoes_usuario` (permissão + unidade + quem concedeu) | sim | ganha `pacote_id` | chaves ganham prefixo (ver §3) |
| `permissoes_historico` | sim | não | vira a auditoria geral na Fase 4 |
| funções `pode()`, `pode_conceder()`, `gere_unidade()`, cascatas de limpeza | sim | `pode()` passa a aceitar chave nova e antiga | o resto da RLS fica intacto |
| `lib/permissoes.ts` (catálogo no código) | sim | chaves com prefixo; traduz as antigas (`chavePermissao`) | espelha `permissoes_catalogo`; ler do banco fica para a 1c |
| login por CPF/MASP/e-mail, senha provisória, desativar | sim | não | já é o "login único" |
| `master` e `frota_geral` | sim | não | Master = Administração geral; frota geral = permissão da Frota |

**Novo:** catálogo de módulos, módulos ligados por secretaria, catálogo de permissões com área,
pacotes, permissão "conceder permissões", quadro de permissões por área, nome/visual CGA e barra de ferramentas.

## 2. Decisões que proponho

1. **Administrador da secretaria = responsável pela secretaria inteira** (já existe na árvore). Ele concede tudo.
   Pode delegar o poder de conceder dando a permissão `nucleo.permissoes_conceder` a alguém (ex.: o estagiário).
2. **Pacote = atalho que liga várias permissões de uma vez.** Cada permissão ligada fica marcada com o pacote
   de origem; tirar o pacote tira só as que vieram dele. Assim as regras de hoje (`pode()`) não mudam.
3. **Chaves com prefixo sem quebrar a produção**, em duas etapas:
   - primeiro o app passa a entender a chave nova **e** a antiga;
   - depois de publicado, uma migration troca as chaves gravadas (`veiculos_editar` → `frota.veiculos_editar`).
   O banco aceita as duas formas no meio do caminho.
4. **Tabelas do núcleo continuam em `public`** (mover `profiles` para outro schema quebraria tudo). Módulos
   novos (Sprint, Diário) ganham schema próprio.
5. **CNH e motorista ficam onde estão até a Fase 6.** O pacote "Motorista" entra no catálogo, mas a regra de
   quem é motorista não muda agora.
6. **Toda secretaria que existe hoje fica com o módulo Frota ligado.** Sprint, Leis e Loteamentos entram desligados.

## 3. Catálogo de permissões (por área do site)

| Área | Chaves |
|---|---|
| Pessoas e estrutura | `nucleo.pessoas_cadastrar`, `nucleo.pessoas_editar`, `nucleo.pessoas_desativar`, `nucleo.unidades_editar`, `nucleo.permissoes_conceder` (nova) |
| Sprint | `sprint.gerir`, `sprint.ver_secretaria` (entram desligadas até a Fase 3) |
| Frota | `frota.veiculos_editar`, `frota.veiculos_compartilhar`, `frota.veiculos_manutencao`, `frota.veiculos_excluir`, `frota.reservas_por_outro`, `frota.reservas_editar`, `frota.reservas_aprovar`, `frota.reservas_excluir`, `frota.relatorios`, `frota.portaria`, `frota.geral` (só o Master liga) |
| Leis e Diário | `diario.consultar` (Fase 2) |
| Avisos e configurações | `nucleo.comunicados` |

## 4. Pacotes

| Pacote | Liga |
|---|---|
| Líder | `sprint.gerir`, `sprint.ver_secretaria`, `frota.reservas_aprovar`, `frota.relatorios`, `nucleo.pessoas_cadastrar`, `nucleo.pessoas_editar` |
| Organizador | `nucleo.unidades_editar`, `nucleo.pessoas_cadastrar`, `nucleo.pessoas_editar`, `nucleo.comunicados` (não inclui conceder) |
| Gestor de frota | os 8 de veículos e reservas (o atalho que já existe) |
| Portaria | `frota.portaria` |
| Motorista | `frota.motorista` (só catálogo nesta fase) |

O pacote só liga o que é de módulo ligado para a secretaria da pessoa.

## 5. Partes da Fase 1 (cada uma em commit próprio, no branch `feat/cga-nucleo`)

| Parte | O que entrega | Muda algo para quem usa? |
|---|---|---|
| **1a. Banco do núcleo** | migration `0031_nucleo_cga.sql`: tabelas `modulos`, `secretaria_modulos`, `permissoes_catalogo`, `pacotes`, `pacote_permissoes`; coluna `permissoes_usuario.pacote_id`; função que traduz chave antiga ↔ nova; `pode()` aceitando as duas; `nucleo.permissoes_conceder` em `pode_conceder()` | não |
| **1b. App entende as chaves novas** | app usa as chaves novas e traduz as antigas (catálogo do banco lido na 1c). Depois do deploy: migration `0032` renomeia as chaves gravadas | não |
| **1c. Quadro de permissões** | aba Permissões por área, pacotes como botões no topo, resumo em português ("Maria pode…"), só áreas de módulos ligados | sim, tela nova para gestores |
| **1d. Cara de CGA** | nome e visual CGA, barra superior de ferramentas (Início · Frota, os outros aparecem quando ligados), tela de módulos por secretaria para o Master | sim, visual |

**Feito:** 1a (0031), 1b (código + 0032), 1c (quadro de permissões) e 1d (cara de CGA). Todos testados no banco local com os perfis de teste. Nada vai para produção
nem para o GitHub sem você conferir.

## 6. Ordem para publicar (quando você mandar)
1. Rodar a `0031` no SQL Editor (não muda comportamento; pode rodar de novo sem estragar nada).
2. Publicar o código (1b, 1c e 1d juntas).
3. Rodar a `0032` (troca as chaves gravadas).

## 7. Notas da 1c
- O quadro lê o catálogo, os pacotes e os módulos do banco (`lib/data/nucleo.ts`, `lib/store/nucleo.ts`).
- Ficam fora da tela por enquanto: "Gestão da frota geral" (o Master liga em Configurações) e "Motorista" (Fase 6).
- Tirar um pacote mantém o que outro pacote da pessoa também dá (a permissão passa a contar como do outro).
- Quem recebe "Distribuir permissões" passa a ver a aba Permissões da Equipe.

## 8. Notas da 1d
- **A CGA é a casa; a Frota é um produto dentro dela e mantém nome e visual.** Marcas em `lib/sistema.ts` (`MARCAS.cga`, `MARCAS.frota`).
  - Com a cara da CGA: login, "esqueci a senha", Início e o título da aba fora da Frota. Sem logo própria ainda: usa o brasão da Prefeitura (`public/marca/escudo-*.png`).
  - Com a cara da Frota: menu lateral (logo, nome FROTA PML e a logo personalizada de Configurações › Marca), título da aba ("Frota PML · CGA"), tela de carregamento, relatórios, comprovante e e-mails.
- Cores seguem as da PML (#2039EF); a paleta própria da CGA está em aberto.
- Barra de ferramentas na barra de cima (`components/barra-ferramentas.tsx`, lista em `lib/ferramentas.ts`, cada ferramenta com a sua marca): Início · Frota. No celular vira um seletor. Não aparece na Portaria.
- Página Início (`/inicio`): saudação, próximas reservas da pessoa, ferramentas e Avisos. Depois do login a pessoa continua caindo nas Reservas.
- Configurações › Módulos (Master): secretarias × módulos. A Frota fica travada (ligada em todas) e os módulos que não estão prontos aparecem como "em breve".
