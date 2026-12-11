"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarCheck,
  Clock,
  TrendingUp,
  Car,
  MapPin,
  Users,
  Gauge,
  Filter,
  DoorOpen,
  LogIn,
  LogOut,
  AlertTriangle,
  Building2,
  Repeat,
  X,
  Download,
  FileText,
  FileSpreadsheet,
  HardDrive,
  Loader2,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useConfirmacao } from "@/components/confirmacao-provider";
import { MedidorArmazenamento } from "@/components/relatorios/medidor-armazenamento";
import { ExportarLimpar } from "@/components/relatorios/exportar-limpar";
import {
  baixarPdf,
  baixarPlanilha,
  type ArquivoRelatorio,
  type SecaoRelatorio,
} from "@/lib/relatorio-arquivo";
import { Card, CardContent } from "@/components/ui/card";
import { Indicador } from "@/components/indicador";
import { PageHeader } from "@/components/page-header";
import { Segmentado } from "@/components/segmentado";
import { CLASSE_TOM, VISUAL_AGENDAMENTO } from "@/lib/status-visual";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useAgendamentos } from "@/lib/store/agendamentos-context";
import { useVeiculos } from "@/lib/store/veiculos-context";
import { useUsuarios } from "@/lib/store/usuarios-context";
import {
  carregarDadosRelatorio,
  type DadosRelatorioSetores,
} from "@/lib/data/relatorios";
import { useOrgaos } from "@/lib/store/orgaos-context";
import { useSuperintendencias } from "@/lib/store/superintendencias-context";
import { usePerfil } from "@/lib/perfil-context";
import { useAcesso } from "@/lib/store/acesso-context";
import {
  rotuloStatusAgendamento,
  formatDataCurta,
  formatHora,
} from "@/lib/formatters";
import { chaveUnidade, opcoesDeUnidade } from "@/lib/unidades";
import type { Agendamento, StatusAgendamento, Veiculo } from "@/lib/mock/types";
import { MARCAS } from "@/lib/sistema";

const TODOS = "todos";
/** Tolerância para contar saída/devolução como atrasada. */
const TOLERANCIA_MIN = 15;

type Visao = "frota" | "equipe";
type Periodo = "mes" | "30d" | "ano" | "tudo" | "personalizado";

const PERIODOS: { valor: Periodo; label: string }[] = [
  { valor: "mes", label: "Este mês" },
  { valor: "30d", label: "Últimos 30 dias" },
  { valor: "ano", label: "Este ano" },
  { valor: "tudo", label: "Todo o período" },
  { valor: "personalizado", label: "Personalizado…" },
];

const STATUS_LIST: StatusAgendamento[] = [
  "confirmado",
  "em_andamento",
  "concluido",
  "cancelado",
  "substituido",
];

function horasDe(a: Agendamento): number {
  return Math.max(
    0,
    (new Date(a.fim).getTime() - new Date(a.inicio).getTime()) / 3600000,
  );
}
function kmDe(a: Agendamento): number {
  if (a.kmSaida === undefined || a.kmRetorno === undefined) return 0;
  return Math.max(0, a.kmRetorno - a.kmSaida);
}
function minutosEntre(depois: string, antes: string): number {
  return (new Date(depois).getTime() - new Date(antes).getTime()) / 60000;
}
const saiuAtrasado = (a: Agendamento) =>
  !!a.checkinEm && minutosEntre(a.checkinEm, a.inicio) > TOLERANCIA_MIN;
const devolveuAtrasado = (a: Agendamento) =>
  !!a.checkoutEm && minutosEntre(a.checkoutEm, a.fim) > TOLERANCIA_MIN;

/** Pessoas (perfis) envolvidas na viagem: solicitante, motorista, passageiros. */
function envolvidos(a: Agendamento): string[] {
  const ids = [a.solicitanteId];
  if (a.motoristaId) ids.push(a.motoristaId);
  for (const p of a.passageiros ?? []) {
    if (p.tipo === "usuario") ids.push(p.usuarioId);
  }
  return ids;
}

/** O que a pessoa pode escolher pôr no arquivo baixado. */
type SecaoId =
  | "resumo"
  | "status"
  | "veiculos"
  | "secretarias"
  | "destinos"
  | "pessoas"
  | "atrasos"
  | "lista";

const SECOES: { id: SecaoId; rotulo: string; descricao: string }[] = [
  {
    id: "resumo",
    rotulo: "Resumo",
    descricao: "Total de reservas, concluídas, canceladas, horas e km.",
  },
  {
    id: "status",
    rotulo: "Reservas por status",
    descricao: "Quantas pendentes, confirmadas, em andamento, concluídas…",
  },
  {
    id: "veiculos",
    rotulo: "Veículos mais reservados",
    descricao: "Cada veículo com reservas, horas e km, do mais usado ao menos.",
  },
  {
    id: "secretarias",
    rotulo: "Comparação entre secretarias",
    descricao: "Reservas, horas, km e atrasos de cada secretaria.",
  },
  {
    id: "destinos",
    rotulo: "Destinos mais frequentes",
    descricao: "Para onde mais se vai.",
  },
  {
    id: "pessoas",
    rotulo: "Quem mais reserva",
    descricao: "Pessoas com mais reservas no período.",
  },
  {
    id: "atrasos",
    rotulo: "Saídas e devoluções com atraso",
    descricao: "Quem saiu ou devolveu mais de 15 min depois do horário.",
  },
  {
    id: "lista",
    rotulo: "Lista de reservas",
    descricao: "Uma linha por reserva, com veículo, pessoas, destino e km.",
  },
];

function intervaloDo(
  periodo: Periodo,
  de: string,
  ate: string,
): { ini: number; fim: number } {
  const agora = new Date();
  const infinito = { ini: -Infinity, fim: Infinity };
  switch (periodo) {
    case "mes":
      return {
        ini: new Date(agora.getFullYear(), agora.getMonth(), 1).getTime(),
        fim: new Date(agora.getFullYear(), agora.getMonth() + 1, 1).getTime(),
      };
    case "30d":
      return { ini: agora.getTime() - 30 * 86400000, fim: agora.getTime() };
    case "ano":
      return {
        ini: new Date(agora.getFullYear(), 0, 1).getTime(),
        fim: new Date(agora.getFullYear() + 1, 0, 1).getTime(),
      };
    case "personalizado":
      return {
        ini: de ? new Date(`${de}T00:00:00`).getTime() : -Infinity,
        fim: ate ? new Date(`${ate}T23:59:59`).getTime() : Infinity,
      };
    default:
      return infinito;
  }
}

/**
 * Dados dos setores que o Master liberou para a pessoa (0045). Só busca
 * quando `ligado`: Master e frota geral já têm tudo nas listas do app.
 */
function useDadosSetores(ligado: boolean): DadosRelatorioSetores | null {
  const [dados, setDados] = useState<DadosRelatorioSetores | null>(null);
  useEffect(() => {
    if (!ligado) return;
    let vivo = true;
    carregarDadosRelatorio()
      .then((d) => {
        if (vivo) setDados(d);
      })
      .catch((e) => console.warn("Falha ao carregar os dados dos setores", e));
    return () => {
      vivo = false;
    };
  }, [ligado]);
  return ligado ? dados : null;
}

/** Junta duas listas pelo id (a primeira manda). */
function juntarPorId<T extends { id: string }>(a: T[], b: T[] | undefined): T[] {
  if (!b || b.length === 0) return a;
  const ids = new Set(a.map((x) => x.id));
  return [...a, ...b.filter((x) => !ids.has(x.id))];
}

/**
 * Relatórios.
 * - Setores liberados pelo Master (0045): a pessoa vê os carros e a equipe
 *   das unidades que ele escolheu, mesmo sem ser responsável por elas.
 * - "Frota que você gere": reservas dos veículos que a pessoa GERE
 *   (responsável pela unidade do carro, frota geral ou Master). Frota geral
 *   e Master veem todas as secretarias, com a comparação entre elas.
 * - "Uso pela sua equipe": viagens das pessoas do galho do gestor em
 *   qualquer carro, inclusive emprestado de outra unidade ou secretaria.
 */
export function RelatoriosScreen() {
  const { agendamentos: agendamentosApp } = useAgendamentos();
  const { veiculos: veiculosApp } = useVeiculos();
  const { usuarios: usuariosApp } = useUsuarios();
  const { orgaos, buscarPorId: buscarOrgao } = useOrgaos();
  const { superintendencias, buscarPorId: buscarSub } = useSuperintendencias();
  const { usuario } = usePerfil();
  const acesso = useAcesso();
  const setores = useDadosSetores(
    acesso.temRelatorios && !acesso.ehMaster && !acesso.frotaGeral,
  );
  const agendamentos = useMemo(
    () => juntarPorId(agendamentosApp, setores?.agendamentos),
    [agendamentosApp, setores],
  );
  const veiculos = useMemo(
    () => juntarPorId(veiculosApp, setores?.veiculos),
    [veiculosApp, setores],
  );
  const usuarios = useMemo(
    () => juntarPorId(usuariosApp, setores?.pessoas),
    [usuariosApp, setores],
  );
  const usuarioPorId = useMemo(
    () => new Map(usuarios.map((u) => [u.id, u])),
    [usuarios],
  );
  const buscarUsuario = useCallback(
    (id: string) => usuarioPorId.get(id),
    [usuarioPorId],
  );
  const { avisar } = useConfirmacao();
  const [baixando, setBaixando] = useState(false);
  const [escolhaAberta, setEscolhaAberta] = useState(false);
  const [escolhidas, setEscolhidas] = useState<Set<SecaoId>>(
    () => new Set<SecaoId>(["resumo", "status", "veiculos", "lista"]),
  );

  // Responsável por alguma unidade, permissão avulsa "relatórios" (0023)
  // ou setores liberados pelo Master (0045).
  const temEquipe = acesso.temAlguma("frota.relatorios") || acesso.temRelatorios;
  const podeFrota = acesso.frotaGeral || temEquipe;
  const podeRel = useCallback(
    (sec: string, sup: string | null) =>
      acesso.pode("frota.relatorios", sec, sup) || acesso.relatorioVe(sec, sup),
    [acesso],
  );

  const [visao, setVisao] = useState<Visao>(podeFrota ? "frota" : "equipe");
  const [periodo, setPeriodo] = useState<Periodo>("mes");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [fSecretaria, setFSecretaria] = useState(TODOS);
  const [fUnidade, setFUnidade] = useState(TODOS);
  const [fVeiculo, setFVeiculo] = useState(TODOS);
  const [fPessoa, setFPessoa] = useState(TODOS);
  const [fStatus, setFStatus] = useState(TODOS);
  // "Agora" fixo ao abrir a tela (Date.now() no render é impuro).
  const [agoraRef] = useState(() => Date.now());

  function limparFiltros() {
    setPeriodo("mes");
    setDe("");
    setAte("");
    setFSecretaria(TODOS);
    setFUnidade(TODOS);
    setFVeiculo(TODOS);
    setFPessoa(TODOS);
    setFStatus(TODOS);
  }
  function trocarVisao(v: Visao) {
    setVisao(v);
    setFSecretaria(TODOS);
    setFUnidade(TODOS);
    setFVeiculo(TODOS);
    setFPessoa(TODOS);
  }

  const veiculoPorId = useMemo(
    () => new Map(veiculos.map((v) => [v.id, v])),
    [veiculos],
  );

  // ---- Escopo da visão (antes dos filtros) --------------------------------
  const geridos = useMemo(
    () =>
      veiculos.filter(
        (v) =>
          acesso.frotaGeral || podeRel(v.secretariaId, v.superintendenciaId),
      ),
    [veiculos, acesso.frotaGeral, podeRel],
  );
  const equipe = useMemo(
    () =>
      usuarios.filter(
        (u) =>
          u.id === usuario.id || podeRel(u.secretariaId, u.superintendenciaId),
      ),
    [usuarios, podeRel, usuario.id],
  );
  const idsEquipe = useMemo(() => new Set(equipe.map((u) => u.id)), [equipe]);

  const escopo = useMemo(() => {
    if (visao === "frota") {
      const ids = new Set(geridos.map((v) => v.id));
      return agendamentos.filter((a) => ids.has(a.veiculoId));
    }
    return agendamentos.filter((a) =>
      envolvidos(a).some((id) => idsEquipe.has(id)),
    );
  }, [visao, geridos, agendamentos, idsEquipe]);

  // ---- Opções dos filtros -------------------------------------------------
  const secretariasNoEscopo = useMemo(() => {
    const ids = new Set(geridos.map((v) => v.secretariaId));
    return orgaos.filter((o) => ids.has(o.id));
  }, [geridos, orgaos]);
  const multiSecretaria = visao === "frota" && secretariasNoEscopo.length > 1;

  const opcoesUnidade = useMemo(() => {
    if (visao === "frota") {
      const chaves = new Set(
        geridos
          .filter(
            (v) => fSecretaria === TODOS || v.secretariaId === fSecretaria,
          )
          .map((v) => chaveUnidade(v.secretariaId, v.superintendenciaId)),
      );
      return opcoesDeUnidade(orgaos, superintendencias, (sec, sup) =>
        chaves.has(chaveUnidade(sec, sup)),
      );
    }
    return opcoesDeUnidade(orgaos, superintendencias, podeRel);
  }, [visao, geridos, fSecretaria, orgaos, superintendencias, podeRel]);

  const opcoesVeiculo = useMemo(() => {
    const base: Veiculo[] =
      visao === "frota"
        ? geridos
        : Array.from(new Set(escopo.map((a) => a.veiculoId)))
            .map((id) => veiculoPorId.get(id))
            .filter((v): v is Veiculo => !!v);
    return base
      .filter((v) => fSecretaria === TODOS || v.secretariaId === fSecretaria)
      .sort((a, b) => a.placa.localeCompare(b.placa));
  }, [visao, geridos, escopo, veiculoPorId, fSecretaria]);

  const opcoesPessoa = useMemo(() => {
    const ids =
      visao === "equipe"
        ? equipe.map((u) => u.id)
        : Array.from(
            new Set(
              escopo.flatMap((a) =>
                a.motoristaId
                  ? [a.solicitanteId, a.motoristaId]
                  : [a.solicitanteId],
              ),
            ),
          );
    return ids
      .map((id) => buscarUsuario(id))
      .filter((u): u is NonNullable<typeof u> => !!u)
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [visao, equipe, escopo, buscarUsuario]);

  // ---- Aplica os filtros --------------------------------------------------
  const { ini, fim } = intervaloDo(periodo, de, ate);
  const noPeriodo = (iso?: string) => {
    if (!iso) return false;
    const t = new Date(iso).getTime();
    return t >= ini && t < fim;
  };

  /** Filtros que não são de data (servem para reservas e movimentos). */
  const passaFiltros = (a: Agendamento): boolean => {
    const v = veiculoPorId.get(a.veiculoId);
    if (fStatus !== TODOS && a.status !== fStatus) return false;
    if (fVeiculo !== TODOS && a.veiculoId !== fVeiculo) return false;
    if (fSecretaria !== TODOS && v?.secretariaId !== fSecretaria) return false;
    if (fPessoa !== TODOS && !envolvidos(a).includes(fPessoa)) return false;
    if (fUnidade !== TODOS) {
      if (visao === "frota") {
        if (
          !v ||
          chaveUnidade(v.secretariaId, v.superintendenciaId) !== fUnidade
        ) {
          return false;
        }
      } else {
        const daUnidade = envolvidos(a).some((id) => {
          const u = buscarUsuario(id);
          return (
            !!u &&
            idsEquipe.has(id) &&
            chaveUnidade(u.secretariaId, u.superintendenciaId) === fUnidade
          );
        });
        if (!daUnidade) return false;
      }
    }
    return true;
  };

  const filtradosSemData = escopo.filter(passaFiltros);
  const ags = filtradosSemData.filter((a) => noPeriodo(a.inicio));

  // ---- Números -------------------------------------------------------------
  const horas = ags.reduce((t, a) => t + horasDe(a), 0);
  const km = ags.reduce((t, a) => t + kmDe(a), 0);
  const concluidas = ags.filter((a) => a.status === "concluido").length;
  const canceladas = ags.filter((a) => a.status === "cancelado").length;
  // Confirmada cujo horário já passou sem a corrida ser aberta: fica no
  // histórico de quem reservou (decisão de 01/12/2026), não é "ativa".
  // eslint-disable-next-line react-hooks/purity
  const agoraMs = Date.now();
  const semCorrida = ags.filter(
    (a) => a.status === "confirmado" && new Date(a.fim).getTime() < agoraMs,
  ).length;
  const ativas =
    ags.filter((a) =>
      ["pendente", "confirmado", "em_andamento"].includes(a.status),
    ).length - semCorrida;

  /** Na visão equipe: o carro é de fora do galho (emprestado)? */
  const deFora = (a: Agendamento) => {
    const v = veiculoPorId.get(a.veiculoId);
    return !v || !podeRel(v.secretariaId, v.superintendenciaId);
  };
  const emprestadas = visao === "equipe" ? ags.filter(deFora).length : 0;

  const porStatus = STATUS_LIST.map((s) => ({
    status: s,
    qtd: ags.filter((a) => a.status === s).length,
  }));

  const contar = <K,>(chaves: K[]) => {
    const m = new Map<K, number>();
    for (const k of chaves) m.set(k, (m.get(k) ?? 0) + 1);
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
  };
  const topVeiculos = contar(ags.map((a) => a.veiculoId))
    .slice(0, 5)
    .map(([id, qtd]) => ({ rotulo: rotuloVeiculo(veiculoPorId.get(id)), qtd }));
  const topDestinos = contar(ags.map((a) => a.destino.trim() || "—"))
    .slice(0, 5)
    .map(([rotulo, qtd]) => ({ rotulo, qtd }));
  const topPessoas = contar(
    visao === "equipe"
      ? ags.flatMap((a) => envolvidos(a).filter((id) => idsEquipe.has(id)))
      : ags.map((a) => a.solicitanteId),
  )
    .slice(0, 5)
    .map(([id, qtd]) => ({
      rotulo: buscarUsuario(id)?.nome ?? "Pessoa de outra secretaria",
      qtd,
    }));

  // ---- Comparação entre secretarias (frota geral / Master) ----------------
  const comparacao = multiSecretaria
    ? secretariasNoEscopo
        .filter((o) => fSecretaria === TODOS || o.id === fSecretaria)
        .map((o) => {
          const daSec = ags.filter(
            (a) => veiculoPorId.get(a.veiculoId)?.secretariaId === o.id,
          );
          return {
            id: o.id,
            sigla: o.sigla,
            nome: o.nome,
            veiculos: geridos.filter((v) => v.secretariaId === o.id).length,
            reservas: daSec.length,
            concluidas: daSec.filter((a) => a.status === "concluido").length,
            horas: daSec.reduce((t, a) => t + horasDe(a), 0),
            km: daSec.reduce((t, a) => t + kmDe(a), 0),
            atrasos: daSec.filter(devolveuAtrasado).length,
          };
        })
        .sort((a, b) => b.reservas - a.reservas)
    : [];

  // ---- Movimentação da portaria -------------------------------------------
  const agora = agoraRef;
  const saidas = filtradosSemData.filter((a) => noPeriodo(a.checkinEm));
  const retornos = filtradosSemData.filter((a) => noPeriodo(a.checkoutEm));
  const saidasAtrasadas = saidas.filter(saiuAtrasado);
  const devolucoesAtrasadas = retornos.filter(devolveuAtrasado);
  const foraAtrasados = filtradosSemData.filter(
    (a) =>
      a.status === "em_andamento" &&
      !a.checkoutEm &&
      new Date(a.fim).getTime() + TOLERANCIA_MIN * 60000 < agora,
  );
  const movimentos = [
    ...saidas.map((a) => ({
      a,
      tipo: "saida" as const,
      em: a.checkinEm!,
      atraso: saiuAtrasado(a) ? minutosEntre(a.checkinEm!, a.inicio) : 0,
    })),
    ...retornos.map((a) => ({
      a,
      tipo: "retorno" as const,
      em: a.checkoutEm!,
      atraso: devolveuAtrasado(a) ? minutosEntre(a.checkoutEm!, a.fim) : 0,
    })),
  ]
    .sort((x, y) => new Date(y.em).getTime() - new Date(x.em).getTime())
    .slice(0, 12);

  // ---- Viagens da equipe (lista) ------------------------------------------
  const viagensEquipe =
    visao === "equipe"
      ? ags
          .slice()
          .sort(
            (a, b) =>
              new Date(b.inicio).getTime() - new Date(a.inicio).getTime(),
          )
      : [];

  const filtrosAtivos =
    periodo !== "mes" ||
    [fSecretaria, fUnidade, fVeiculo, fPessoa, fStatus].some(
      (f) => f !== TODOS,
    );

  function rotuloVeiculo(v?: Veiculo): string {
    if (!v) return "Veículo de outra secretaria";
    return `${[v.marca, v.modelo].filter(Boolean).join(" ")} · ${v.placa}`;
  }
  function rotuloUnidadeVeiculo(v?: Veiculo): string {
    if (!v) return "";
    const sec = buscarOrgao(v.secretariaId)?.sigla ?? "";
    const sub = v.superintendenciaId
      ? buscarSub(v.superintendenciaId)?.sigla
      : "";
    return sub ? `${sec} › ${sub}` : sec;
  }

  // ---- Baixar (PDF ou planilha) com exatamente o que os filtros mostram ----
  function montarArquivo(): ArquivoRelatorio {
    const data = (iso: string) => new Date(iso).toLocaleDateString("pt-BR");
    const hora = (iso: string) =>
      new Date(iso).toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
      });
    const n = (x: number) =>
      x.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
    const rotuloPeriodo =
      periodo === "personalizado"
        ? `${de ? data(`${de}T12:00:00`) : "início"} a ${ate ? data(`${ate}T12:00:00`) : "hoje"}`
        : (PERIODOS.find((p) => p.valor === periodo)?.label ?? "");
    const filtros: string[] = [];
    if (fSecretaria !== TODOS) {
      filtros.push(`Secretaria: ${buscarOrgao(fSecretaria)?.sigla ?? "—"}`);
    }
    if (fUnidade !== TODOS) {
      const o = opcoesUnidade.find(
        (x) => chaveUnidade(x.secretariaId, x.superintendenciaId) === fUnidade,
      );
      filtros.push(`Unidade: ${o?.rotulo ?? "—"}`);
    }
    if (fVeiculo !== TODOS) {
      filtros.push(`Veículo: ${rotuloVeiculo(veiculoPorId.get(fVeiculo))}`);
    }
    if (fPessoa !== TODOS) {
      filtros.push(`Pessoa: ${buscarUsuario(fPessoa)?.nome ?? "—"}`);
    }
    if (fStatus !== TODOS) {
      filtros.push(
        `Status: ${rotuloStatusAgendamento(fStatus as StatusAgendamento)}`,
      );
    }
    const agora = new Date().toISOString();
    const ordenadas = [...ags].sort((a, b) => a.inicio.localeCompare(b.inicio));

    /** Agrupa e soma reservas, horas e km por chave; mais reservas primeiro. */
    const agrupar = (chave: (a: Agendamento) => string) => {
      const m = new Map<string, { qtd: number; horas: number; km: number }>();
      for (const a of ags) {
        const k = chave(a);
        const g = m.get(k) ?? { qtd: 0, horas: 0, km: 0 };
        g.qtd += 1;
        g.horas += horasDe(a);
        g.km += kmDe(a);
        m.set(k, g);
      }
      return Array.from(m.entries()).sort((x, y) => y[1].qtd - x[1].qtd);
    };

    const secoes: SecaoRelatorio[] = [];
    for (const { id, rotulo } of SECOES) {
      if (!escolhidas.has(id)) continue;
      if (id === "secretarias" && !multiSecretaria) continue;
      if (id === "resumo") {
        secoes.push({
          titulo: rotulo,
          cabecalho: ["Indicador", "Valor"],
          linhas: [
            ["Reservas", String(ags.length)],
            ["Ativas", String(ativas)],
            ["Concluídas", String(concluidas)],
            ["Canceladas", String(canceladas)],
            ["Reservas sem corrida aberta", String(semCorrida)],
            ["Horas reservadas", n(horas)],
            ["Km rodados", n(km)],
          ],
        });
      } else if (id === "status") {
        secoes.push({
          titulo: rotulo,
          cabecalho: ["Status", "Reservas", "% do total"],
          linhas: porStatus.map((p) => [
            rotuloStatusAgendamento(p.status),
            String(p.qtd),
            ags.length ? `${n((p.qtd / ags.length) * 100)}%` : "—",
          ]),
        });
      } else if (id === "veiculos") {
        secoes.push({
          titulo: rotulo,
          cabecalho: ["Veículo", "Unidade", "Reservas", "Horas", "Km"],
          linhas: agrupar((a) => a.veiculoId).map(([vid, g]) => {
            const v = veiculoPorId.get(vid);
            return [
              rotuloVeiculo(v),
              rotuloUnidadeVeiculo(v) || "—",
              String(g.qtd),
              n(g.horas),
              n(g.km),
            ];
          }),
        });
      } else if (id === "secretarias") {
        const linhas = agrupar(
          (a) => veiculoPorId.get(a.veiculoId)?.secretariaId ?? "",
        ).map(([sid, g]) => {
          const daSec = ags.filter(
            (a) => (veiculoPorId.get(a.veiculoId)?.secretariaId ?? "") === sid,
          );
          return [
            sid ? (buscarOrgao(sid)?.sigla ?? "—") : "Outra secretaria",
            String(g.qtd),
            String(daSec.filter((a) => a.status === "concluido").length),
            n(g.horas),
            n(g.km),
            String(daSec.filter(devolveuAtrasado).length),
          ];
        });
        secoes.push({
          titulo: rotulo,
          cabecalho: [
            "Secretaria",
            "Reservas",
            "Concluídas",
            "Horas",
            "Km",
            "Devoluções atrasadas",
          ],
          linhas,
        });
      } else if (id === "destinos") {
        secoes.push({
          titulo: rotulo,
          cabecalho: ["Destino", "Reservas", "Km"],
          linhas: agrupar((a) => a.destino.trim() || "—").map(([d, g]) => [
            d,
            String(g.qtd),
            n(g.km),
          ]),
        });
      } else if (id === "pessoas") {
        secoes.push({
          titulo: rotulo,
          cabecalho: ["Pessoa", "Reservas", "Horas", "Km"],
          linhas: agrupar((a) => a.solicitanteId).map(([pid, g]) => [
            buscarUsuario(pid)?.nome ?? "Pessoa de outra secretaria",
            String(g.qtd),
            n(g.horas),
            n(g.km),
          ]),
        });
      } else if (id === "atrasos") {
        const linhas = [
          ...saidasAtrasadas.map((a) => ({
            a,
            tipo: "Saída",
            previsto: a.inicio,
            real: a.checkinEm!,
          })),
          ...devolucoesAtrasadas.map((a) => ({
            a,
            tipo: "Devolução",
            previsto: a.fim,
            real: a.checkoutEm!,
          })),
        ]
          .sort((x, y) => x.real.localeCompare(y.real))
          .map(({ a, tipo, previsto, real }) => [
            data(real),
            tipo,
            rotuloVeiculo(veiculoPorId.get(a.veiculoId)),
            buscarUsuario(a.motoristaId ?? a.solicitanteId)?.nome ?? "—",
            hora(previsto),
            hora(real),
            `${Math.round(minutosEntre(real, previsto))} min`,
          ]);
        secoes.push({
          titulo: rotulo,
          cabecalho: [
            "Data",
            "Tipo",
            "Veículo",
            "Condutor",
            "Previsto",
            "Real",
            "Atraso",
          ],
          linhas,
        });
      } else if (id === "lista") {
        secoes.push({
          titulo: rotulo,
          cabecalho: [
            "Data",
            "Horário",
            "Veículo",
            "Unidade do veículo",
            "Solicitante",
            "Motorista",
            "Destino",
            "Status",
            "Saída",
            "Retorno",
            "KM",
          ],
          linhas: ordenadas.map((a) => {
            const v = veiculoPorId.get(a.veiculoId);
            const k = kmDe(a);
            return [
              data(a.inicio),
              a.diaTodo ? "Dia todo" : `${hora(a.inicio)}–${hora(a.fim)}`,
              rotuloVeiculo(v),
              rotuloUnidadeVeiculo(v) || "—",
              buscarUsuario(a.solicitanteId)?.nome ?? "—",
              a.motoristaId ? (buscarUsuario(a.motoristaId)?.nome ?? "—") : "—",
              a.destino || "—",
              rotuloStatusAgendamento(a.status),
              a.checkinEm ? `${data(a.checkinEm)} ${hora(a.checkinEm)}` : "—",
              a.checkoutEm
                ? `${data(a.checkoutEm)} ${hora(a.checkoutEm)}`
                : "—",
              k ? String(k) : "—",
            ];
          }),
        });
      }
    }

    return {
      titulo: `Relatório da frota — ${MARCAS.frota.nome}`,
      linhasInfo: [
        `${visao === "frota" ? "Frota que você gere" : "Uso pela sua equipe"} · Período: ${rotuloPeriodo}`,
        filtros.length ? filtros.join("  ·  ") : "Sem outros filtros",
        `Gerado por ${usuario.nome} em ${data(agora)} ${hora(agora)}`,
      ],
      secoes,
      nomeArquivo: `relatorio-frota_${new Date().toLocaleDateString("sv-SE")}`,
    };
  }

  function alternarSecao(id: SecaoId, ligar: boolean) {
    setEscolhidas((atual) => {
      const nova = new Set(atual);
      if (ligar) nova.add(id);
      else nova.delete(id);
      return nova;
    });
  }

  async function baixar(formato: "pdf" | "planilha") {
    setBaixando(true);
    try {
      const t = montarArquivo();
      if (formato === "pdf") await baixarPdf(t);
      else baixarPlanilha(t);
      setEscolhaAberta(false);
    } catch (e) {
      console.error(e);
      await avisar({
        titulo: "Não foi possível baixar",
        mensagem: "Tente de novo. Se continuar, recarregue a página.",
      });
    } finally {
      setBaixando(false);
    }
  }

  return (
    <div className="min-h-full bg-muted/50 p-4 md:p-6 space-y-6">
      <PageHeader
        titulo="Relatórios"
        descricao={
          visao === "frota"
            ? acesso.frotaGeral
              ? "Reservas e movimentação dos veículos de todas as secretarias."
              : acesso.temRelatorios
                ? "Reservas e movimentação dos veículos dos setores liberados para você."
                : "Reservas e movimentação dos veículos que você gere."
            : "Viagens das pessoas da sua equipe, em qualquer carro — inclusive os emprestados de outras unidades."
        }
        acao={
          podeFrota &&
          temEquipe && (
            <Segmentado
              rotulo="Visão do relatório"
              className="w-full sm:w-auto [&_button]:px-2 sm:[&_button]:px-4 [&_svg]:hidden sm:[&_svg]:block"
              valor={visao}
              onChange={trocarVisao}
              opcoes={[
                { valor: "frota", rotulo: "Frota que você gere", icone: Car },
                { valor: "equipe", rotulo: "Uso pela sua equipe", icone: Users },
              ]}
            />
          )
        }
      />

      {/* Filtros */}
      <Card>
        <CardContent className="space-y-3 px-4 py-0">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-sm font-medium">
              <Filter className="size-4" />
              Filtros
            </span>
            <div className="flex items-center gap-1">
              {filtrosAtivos && (
                <Button variant="ghost" size="sm" onClick={limparFiltros}>
                  <X className="size-3.5" />
                  Limpar
                </Button>
              )}
              <Button
                size="sm"
                disabled={baixando}
                onClick={() => setEscolhaAberta(true)}
              >
                <Download className="size-4" />
                Baixar relatório
              </Button>
            </div>
          </div>
          <div className="grid gap-2 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <Filtro rotulo="Período">
              <Select
                value={periodo}
                onValueChange={(v) => setPeriodo(v as Periodo)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PERIODOS.map((p) => (
                    <SelectItem key={p.valor} value={p.valor}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Filtro>
            {multiSecretaria && (
              <Filtro rotulo="Secretaria">
                <Select
                  value={fSecretaria}
                  onValueChange={(v) => {
                    setFSecretaria(v);
                    setFUnidade(TODOS);
                    setFVeiculo(TODOS);
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TODOS}>Todas</SelectItem>
                    {secretariasNoEscopo.map((o) => (
                      <SelectItem key={o.id} value={o.id}>
                        {o.sigla} — {o.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Filtro>
            )}
            {opcoesUnidade.length > 1 && (
              <Filtro
                rotulo={
                  visao === "frota" ? "Unidade do veículo" : "Unidade da pessoa"
                }
              >
                <Select value={fUnidade} onValueChange={setFUnidade}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TODOS}>Todas</SelectItem>
                    {opcoesUnidade.map((o) => {
                      const k = chaveUnidade(
                        o.secretariaId,
                        o.superintendenciaId,
                      );
                      return (
                        <SelectItem key={k} value={k}>
                          {"  ".repeat(o.nivel)}
                          {o.rotulo}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </Filtro>
            )}
            <Filtro rotulo="Veículo">
              <Select value={fVeiculo} onValueChange={setFVeiculo}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODOS}>Todos</SelectItem>
                  {opcoesVeiculo.map((v) => (
                    <SelectItem key={v.id} value={v.id}>
                      {v.placa} — {v.modelo}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Filtro>
            <Filtro rotulo="Pessoa">
              <Select value={fPessoa} onValueChange={setFPessoa}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODOS}>Todas</SelectItem>
                  {opcoesPessoa.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Filtro>
            <Filtro rotulo="Status">
              <Select value={fStatus} onValueChange={setFStatus}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODOS}>Todos</SelectItem>
                  {STATUS_LIST.map((s) => (
                    <SelectItem key={s} value={s}>
                      {rotuloStatusAgendamento(s)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Filtro>
          </div>
          {periodo === "personalizado" && (
            <div className="flex flex-wrap items-end gap-2">
              <Filtro rotulo="De">
                <Input
                  type="date"
                  value={de}
                  onChange={(e) => setDe(e.target.value)}
                />
              </Filtro>
              <Filtro rotulo="Até">
                <Input
                  type="date"
                  value={ate}
                  onChange={(e) => setAte(e.target.value)}
                />
              </Filtro>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Totais */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <Indicador
          icone={CalendarCheck}
          rotulo="Reservas"
          valor={ags.length}
          sub={`${ativas} ativas`}
          iconeSoNoGrande
        />
        <Indicador
          icone={Clock}
          rotulo="Horas reservadas"
          valor={horas.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}
          iconeSoNoGrande
        />
        <Indicador
          icone={Gauge}
          rotulo="Km rodados"
          valor={km.toLocaleString("pt-BR")}
          iconeSoNoGrande
        />
        <Indicador
          icone={TrendingUp}
          rotulo="Concluídas"
          tom="encerrada"
          valor={concluidas}
          sub={
            semCorrida > 0
              ? `${semCorrida} sem corrida · ${canceladas} canceladas`
              : `${canceladas} canceladas`
          }
          iconeSoNoGrande
        />
        {visao === "frota" ? (
          <Indicador
            icone={Car}
            rotulo="Veículos"
            valor={opcoesVeiculo.length}
            sub={`${opcoesVeiculo.filter((v) => v.status === "em_uso").length} em uso agora`}
            iconeSoNoGrande
          />
        ) : (
          <Indicador
            icone={Repeat}
            rotulo="Em carros de fora"
            valor={emprestadas}
            sub="de outra unidade ou secretaria"
            iconeSoNoGrande
          />
        )}
        <Indicador
          icone={AlertTriangle}
          rotulo="Devoluções atrasadas"
          tom={devolucoesAtrasadas.length > 0 ? "indisponivel" : "encerrada"}
          valor={devolucoesAtrasadas.length}
          sub={`${foraAtrasados.length} ainda fora`}
          iconeSoNoGrande
        />
      </div>

      {comparacao.length > 1 && (
        <Card>
          <CardContent className="px-4 py-2 sm:px-6">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-bold">
              <Building2 className="size-5 text-primary" />
              Comparação entre secretarias
            </h2>
            {/* Celular: um cartão por secretaria; toque filtra por ela. */}
            <ul className="space-y-2 sm:hidden">
              {comparacao.map((c) => {
                const max = Math.max(1, ...comparacao.map((x) => x.reservas));
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => setFSecretaria(c.id)}
                      className="w-full rounded-xl border bg-card p-3 text-left transition-colors hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="font-bold">{c.sigla}</span>
                        <span className="text-sm text-foreground/80">
                          Filtrar
                        </span>
                      </span>
                      <span className="mt-0.5 block text-sm text-foreground/80">
                        {c.nome}
                      </span>
                      <span className="mt-2 block">
                        <Barra
                          porcentagem={(c.reservas / max) * 100}
                          cor="bg-primary"
                        />
                      </span>
                      <span className="mt-2 grid grid-cols-3 gap-x-3 gap-y-2 text-sm">
                        <NumeroCartao rotulo="Reservas" valor={c.reservas} />
                        <NumeroCartao rotulo="Concluídas" valor={c.concluidas} />
                        <NumeroCartao rotulo="Veículos" valor={c.veiculos} />
                        <NumeroCartao
                          rotulo="Horas"
                          valor={c.horas.toLocaleString("pt-BR", {
                            maximumFractionDigits: 1,
                          })}
                        />
                        <NumeroCartao
                          rotulo="Km"
                          valor={c.km.toLocaleString("pt-BR")}
                        />
                        <NumeroCartao
                          rotulo="Atrasadas"
                          valor={c.atrasos}
                          alerta={c.atrasos > 0}
                        />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="-mx-2 hidden overflow-x-auto sm:block">
              <table className="w-full text-sm min-w-[560px]">
                <thead>
                  <tr className="bg-muted text-left text-xs font-semibold text-foreground/80 uppercase tracking-wide">
                    <th className="px-2 py-2 font-medium">Secretaria</th>
                    <th className="px-2 py-2 font-medium text-right">
                      Veículos
                    </th>
                    <th className="px-2 py-2 font-medium text-right">
                      Reservas
                    </th>
                    <th className="px-2 py-2 font-medium text-right">
                      Concluídas
                    </th>
                    <th className="px-2 py-2 font-medium text-right">Horas</th>
                    <th className="px-2 py-2 font-medium text-right">Km</th>
                    <th className="px-2 py-2 font-medium text-right">
                      Devol. atrasadas
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {comparacao.map((c) => {
                    const max = Math.max(
                      1,
                      ...comparacao.map((x) => x.reservas),
                    );
                    return (
                      <tr
                        key={c.id}
                        className="hover:bg-muted/30 cursor-pointer"
                        onClick={() => setFSecretaria(c.id)}
                        title={`Filtrar por ${c.nome}`}
                      >
                        <td className="px-2 py-2">
                          <div className="font-medium">{c.sigla}</div>
                          <div className="mt-1 w-32">
                            <Barra
                              porcentagem={(c.reservas / max) * 100}
                              cor="bg-primary"
                            />
                          </div>
                        </td>
                        <td className="px-2 py-2 text-right font-mono">
                          {c.veiculos}
                        </td>
                        <td className="px-2 py-2 text-right font-mono">
                          {c.reservas}
                        </td>
                        <td className="px-2 py-2 text-right font-mono">
                          {c.concluidas}
                        </td>
                        <td className="px-2 py-2 text-right font-mono">
                          {c.horas.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                        </td>
                        <td className="px-2 py-2 text-right font-mono">
                          {c.km.toLocaleString("pt-BR")}
                        </td>
                        <td
                          className={cn(
                            "px-2 py-2 text-right font-mono",
                            c.atrasos > 0 && "text-destructive",
                          )}
                        >
                          {c.atrasos}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardContent className="px-4 py-2 sm:px-6">
            <h2 className="mb-4 text-lg font-bold">
              Reservas por status
            </h2>
            <ListaBarras
              itens={porStatus.map((s) => ({
                rotulo: rotuloStatusAgendamento(s.status),
                qtd: s.qtd,
                cor: corPorStatus(s.status),
              }))}
            />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="px-4 py-2 sm:px-6">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-bold">
              <Car className="size-5 text-primary" />
              Veículos mais reservados
            </h2>
            <ListaBarras
              itens={topVeiculos.map((x) => ({ ...x, cor: "bg-primary" }))}
            />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="px-4 py-2 sm:px-6">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-bold">
              <MapPin className="size-5 text-primary" />
              Destinos mais frequentes
            </h2>
            <ListaBarras
              itens={topDestinos.map((x) => ({ ...x, cor: "bg-primary" }))}
            />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="px-4 py-2 sm:px-6">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-bold">
              <Users className="size-5 text-primary" />
              {visao === "equipe" ? "Quem mais viajou" : "Maiores solicitantes"}
            </h2>
            <ListaBarras
              itens={topPessoas.map((x) => ({ ...x, cor: "bg-primary" }))}
            />
          </CardContent>
        </Card>
      </div>

      {/* Portaria */}
      <Card>
        <CardContent className="space-y-4 px-4 py-2 sm:px-6">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <DoorOpen className="size-5 text-primary" />
            Movimentação da portaria
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <MiniNumero rotulo="Saídas" valor={saidas.length} />
            <MiniNumero rotulo="Retornos" valor={retornos.length} />
            <MiniNumero
              rotulo="Saídas atrasadas"
              valor={saidasAtrasadas.length}
              alerta
            />
            <MiniNumero
              rotulo="Devoluções atrasadas"
              valor={devolucoesAtrasadas.length}
              alerta
            />
            <MiniNumero
              rotulo="Atrasados ainda fora"
              valor={foraAtrasados.length}
              alerta
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Atraso = mais de {TOLERANCIA_MIN} min depois do horário reservado.
          </p>
          {movimentos.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhuma saída ou retorno no período.
            </p>
          ) : (
            <ul className="divide-y border rounded-lg">
              {movimentos.map(({ a, tipo, em, atraso }) => {
                const v = veiculoPorId.get(a.veiculoId);
                const quem = buscarUsuario(a.motoristaId ?? a.solicitanteId);
                return (
                  <li
                    key={`${a.id}-${tipo}`}
                    className="flex items-center gap-3 px-3 py-2 text-sm"
                  >
                    {tipo === "saida" ? (
                      <LogOut className="size-4 text-primary shrink-0" />
                    ) : (
                      <LogIn className="size-4 shrink-0 text-st-livre" />
                    )}
                    <span className="w-28 shrink-0 text-muted-foreground text-xs">
                      {formatDataCurta(new Date(em))} {formatHora(em)}
                    </span>
                    <span className="flex-1 min-w-0 truncate">
                      {tipo === "saida" ? "Saída" : "Retorno"} ·{" "}
                      {v ? v.placa : "veículo de outra secretaria"}
                      {quem ? ` · ${quem.nome}` : ""}
                    </span>
                    {atraso > 0 && (
                      <Badge
                        variant="outline"
                        className="border-destructive/40 text-destructive shrink-0"
                      >
                        +{Math.round(atraso)} min
                      </Badge>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {visao === "equipe" && (
        <Card>
          <CardContent className="space-y-3 px-4 py-2 sm:px-6">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Users className="size-5 text-primary" />
              Viagens da equipe
              <span className="text-sm font-normal text-muted-foreground">
                ({viagensEquipe.length})
              </span>
            </h2>
            {viagensEquipe.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nenhuma viagem no período.
              </p>
            ) : (
              <ul className="divide-y border rounded-lg">
                {viagensEquipe.slice(0, 100).map((a) => {
                  const v = veiculoPorId.get(a.veiculoId);
                  const daEquipe = envolvidos(a)
                    .filter((id) => idsEquipe.has(id))
                    .map((id) =>
                      buscarUsuario(id)?.nome.split(" ").slice(0, 2).join(" "),
                    )
                    .filter(Boolean);
                  return (
                    <li
                      key={a.id}
                      className="px-3 py-2 text-sm flex items-center gap-3 flex-wrap"
                    >
                      <span className="w-24 shrink-0 text-xs text-muted-foreground">
                        {formatDataCurta(new Date(a.inicio))}
                      </span>
                      <span className="flex-1 min-w-[180px] truncate">
                        <span className="font-medium">{a.destino || "—"}</span>
                        <span className="text-muted-foreground">
                          {" "}
                          · {Array.from(new Set(daEquipe)).join(", ")}
                        </span>
                      </span>
                      <span className="text-xs text-muted-foreground truncate">
                        {rotuloVeiculo(v)}
                        {v ? ` (${rotuloUnidadeVeiculo(v)})` : ""}
                      </span>
                      {deFora(a) && (
                        <Badge variant="secondary">
                          emprestado
                        </Badge>
                      )}
                      <Badge variant="outline">
                        {rotuloStatusAgendamento(a.status)}
                      </Badge>
                    </li>
                  );
                })}
              </ul>
            )}
            {viagensEquipe.length > 100 && (
              <p className="text-xs text-muted-foreground">
                Mostrando as 100 mais recentes. Use os filtros para refinar.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Escolha do que vai no arquivo */}
      <Dialog open={escolhaAberta} onOpenChange={setEscolhaAberta}>
        <DialogContent className="max-h-[88vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Baixar relatório</DialogTitle>
            <DialogDescription>
              Marque o que quer no arquivo. Tudo segue os filtros da tela (
              {ags.length} reserva{ags.length === 1 ? "" : "s"}).
            </DialogDescription>
          </DialogHeader>
          <ul className="divide-y rounded-lg border">
            {SECOES.filter(
              (x) => x.id !== "secretarias" || multiSecretaria,
            ).map((x) => (
              <li key={x.id}>
                <label className="flex min-h-11 cursor-pointer items-start gap-3 px-3 py-2.5">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4 accent-primary"
                    checked={escolhidas.has(x.id)}
                    onChange={(e) => alternarSecao(x.id, e.target.checked)}
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">
                      {x.rotulo}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {x.descricao}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              variant="outline"
              disabled={baixando || escolhidas.size === 0}
              onClick={() => void baixar("planilha")}
            >
              <FileSpreadsheet className="size-4" />
              Planilha (Excel)
            </Button>
            <Button
              disabled={baixando || escolhidas.size === 0}
              onClick={() => void baixar("pdf")}
            >
              {baixando ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <FileText className="size-4" />
              )}
              PDF
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Armazenamento: o que ocupa espaço e o arquivamento (só Master). */}
      {acesso.ehMaster && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <HardDrive className="size-5 text-primary" />
            Armazenamento
          </h2>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <MedidorArmazenamento />
            <ExportarLimpar />
          </div>
        </section>
      )}
    </div>
  );
}

function Filtro({
  rotulo,
  children,
}: {
  rotulo: string;
  children: React.ReactNode;
}) {
  return (
    <label className="space-y-1 min-w-0 block">
      <span className="text-xs font-medium text-foreground/80">{rotulo}</span>
      {children}
    </label>
  );
}

function NumeroCartao({
  rotulo,
  valor,
  alerta,
}: {
  rotulo: string;
  valor: number | string;
  alerta?: boolean;
}) {
  return (
    <span className="block">
      <span className="block text-xs text-foreground/80">{rotulo}</span>
      <span
        className={cn(
          "block font-semibold tabular-nums",
          alerta && "text-destructive",
        )}
      >
        {valor}
      </span>
    </span>
  );
}

function MiniNumero({
  rotulo,
  valor,
  alerta,
}: {
  rotulo: string;
  valor: number;
  alerta?: boolean;
}) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-xs text-muted-foreground">{rotulo}</p>
      <p
        className={cn(
          "text-xl font-semibold",
          alerta && valor > 0 && "text-destructive",
        )}
      >
        {valor}
      </p>
    </div>
  );
}

function ListaBarras({
  itens,
}: {
  itens: { rotulo: string; qtd: number; cor: string }[];
}) {
  if (itens.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">Sem reservas no filtro.</p>
    );
  }
  const max = Math.max(1, ...itens.map((i) => i.qtd));
  return (
    <ul className="space-y-3">
      {itens.map((i, idx) => (
        <li key={`${i.rotulo}-${idx}`} className="space-y-1">
          <div className="flex items-center justify-between text-sm gap-2">
            <span className="truncate">{i.rotulo}</span>
            <Badge variant="secondary" className="font-mono">
              {i.qtd}
            </Badge>
          </div>
          <Barra porcentagem={(i.qtd / max) * 100} cor={i.cor} />
        </li>
      ))}
    </ul>
  );
}

function Barra({ porcentagem, cor }: { porcentagem: number; cor: string }) {
  return (
    <div className="h-2 rounded-full bg-muted/50 overflow-hidden">
      <div
        className={`h-full ${cor} transition-all`}
        style={{ width: `${Math.max(2, porcentagem)}%` }}
      />
    </div>
  );
}

/** Cor da barra = cor do estado no sistema todo (tokens --st-*). */
function corPorStatus(s: StatusAgendamento): string {
  return CLASSE_TOM[VISUAL_AGENDAMENTO[s].tom].ponto;
}
