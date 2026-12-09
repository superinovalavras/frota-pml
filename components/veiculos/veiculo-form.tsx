"use client";

import { useEffect, useRef, useState } from "react";
import { useAoMudar } from "@/lib/use-ao-mudar";
import {
  AlertTriangle,
  Camera,
  Check,
  Loader2,
  Search,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useVeiculos } from "@/lib/store/veiculos-context";
import { useOrgaos } from "@/lib/store/orgaos-context";
import { lerArquivoComoDataUrl } from "@/lib/imagem";
import { usePerfil } from "@/lib/perfil-context";
import type { Permissao } from "@/lib/permissoes";
import { useAcesso } from "@/lib/store/acesso-context";
import { useSuperintendencias } from "@/lib/store/superintendencias-context";
import { emOrdemDeArvore } from "@/lib/unidades";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { RecortadorFoto } from "@/components/recortador-foto";
import { ManutencaoForm } from "./manutencao-form";
import { DefeitosVeiculo } from "./defeitos-veiculo";
import { buscarManutencaoAtiva } from "@/lib/data/manutencoes";
import { corStatusVeiculo, rotuloStatusVeiculo } from "@/lib/formatters";
import type { Manutencao, StatusVeiculo, Veiculo } from "@/lib/mock/types";

/** Normaliza para busca: sem acentos, minúsculo. */
function normalizarBusca(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Valor do seletor para "frota geral da secretaria" (sem unidade). */
const RAIZ = "__raiz__";

interface Props {
  veiculo: Veiculo | null;
  modo: "criar" | "editar" | null;
  onClose: () => void;
}

export function VeiculoForm({ veiculo, modo, onClose }: Props) {
  const aberto = modo !== null;
  const { salvar, remover, veiculos } = useVeiculos();
  const { orgaos } = useOrgaos();
  const { secretaria } = usePerfil();
  const inputFotoRef = useRef<HTMLInputElement>(null);

  const acesso = useAcesso();
  const { superintendencias } = useSuperintendencias();

  // Quem gere o veículo (Master, frota geral ou responsável pela unidade
  // dele) faz tudo. Quem tem permissão avulsa (migration 0023) faz só o que
  // ela cobre: editar dados, compartilhar, manutenção ou excluir. Os demais
  // só veem (modo leitura). A RLS do banco aplica a mesma regra.
  const noVeiculo = (perm: Permissao) =>
    modo === "editar" && !!veiculo && acesso.podeNoVeiculo(perm, veiculo);
  const podeGerenciarManutencao = noVeiculo("frota.veiculos_manutencao");
  const podeEditar =
    modo === "editar"
      ? noVeiculo("frota.veiculos_editar")
      : acesso.frotaGeral || acesso.temAlguma("frota.veiculos_editar");
  const podeCompartilhar =
    modo === "editar" ? noVeiculo("frota.veiculos_compartilhar") : podeEditar;
  const podeStatus = podeEditar || podeGerenciarManutencao;
  const podeExcluir = noVeiculo("frota.veiculos_excluir");
  const podeSalvar = podeEditar || podeCompartilhar || podeStatus;
  // Trocar a secretaria dona é só da frota geral: cada secretaria mexe só no que é dela.
  const podeTrocarDono = acesso.frotaGeral;

  function toggleSecretariaVisivel(id: string) {
    setSecretariasVisiveis((atual) =>
      atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id],
    );
  }

  const [nome, setNome] = useState("");
  const [placa, setPlaca] = useState("");
  const [lugares, setLugares] = useState("5");
  const [status, setStatus] = useState<StatusVeiculo>("disponivel");
  const [secretariaDono, setSecretariaDono] = useState<string>("");
  const [unidade, setUnidade] = useState<string>(RAIZ);
  const [filtroDono, setFiltroDono] = useState("");
  const [secretariasVisiveis, setSecretariasVisiveis] = useState<string[]>([]);
  const [filtroOrgao, setFiltroOrgao] = useState("");
  const [observacoes, setObservacoes] = useState("");

  // Cálculos SEMPRE depois dos estados acima (senão dá "cannot access before
  // initialization" e derruba a tela de veículos).
  const outrasSecretarias = orgaos.filter((o) => o.id !== secretariaDono);
  // Unidades onde o veículo pode ficar: as que a pessoa gere (todas, para a frota geral).
  const raizPermitida =
    acesso.frotaGeral || acesso.pode("frota.veiculos_editar", secretariaDono, null);
  const opcoesUnidade = emOrdemDeArvore(superintendencias, secretariaDono).filter(
    ({ s }) =>
      acesso.frotaGeral || acesso.pode("frota.veiculos_editar", secretariaDono, s.id),
  );
  const donoFiltrado = orgaos.filter((o) => {
    if (!podeTrocarDono && o.id !== secretariaDono) return false;
    const termo = normalizarBusca(filtroDono.trim());
    if (!termo) return true;
    return normalizarBusca(`${o.nome} ${o.sigla}`).includes(termo);
  });
  const secretariasFiltradas = outrasSecretarias.filter((o) => {
    const termo = normalizarBusca(filtroOrgao.trim());
    if (!termo) return true;
    return normalizarBusca(`${o.nome} ${o.sigla}`).includes(termo);
  });
  const [fotoUrl, setFotoUrl] = useState<string | undefined>(undefined);
  const [carregandoFoto, setCarregandoFoto] = useState(false);
  const [imagemParaRecortar, setImagemParaRecortar] = useState<string | null>(
    null,
  );
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [manutAberta, setManutAberta] = useState(false);
  const [manutAtiva, setManutAtiva] = useState<Manutencao | null>(null);

  // Resetar campos ao abrir
  useAoMudar([aberto, modo, veiculo], () => {
    if (!aberto) return;
    if (modo === "editar" && veiculo) {
      const nomeCompleto = [veiculo.marca, veiculo.modelo]
        .filter(Boolean)
        .join(" ");
      setNome(nomeCompleto || veiculo.modelo);
      setPlaca(veiculo.placa);
      setLugares(String(veiculo.lugares ?? 5));
      setStatus(veiculo.status);
      setSecretariaDono(veiculo.secretariaId);
      setUnidade(veiculo.superintendenciaId ?? RAIZ);
      setFiltroDono("");
      setSecretariasVisiveis(veiculo.secretariasVisiveis ?? []);
      setFiltroOrgao("");
      setObservacoes(veiculo.observacoes ?? "");
      setFotoUrl(veiculo.fotoUrl);
    } else {
      setNome("");
      setPlaca("");
      setLugares("5");
      setStatus("disponivel");
      setSecretariaDono(secretaria.id);
      // Padrão: frota geral da secretaria, se a pessoa puder; senão a
      // primeira unidade que ela gere.
      setUnidade(
        acesso.frotaGeral || acesso.pode("frota.veiculos_editar", secretaria.id, null)
          ? RAIZ
          : (emOrdemDeArvore(superintendencias, secretaria.id).find(({ s }) =>
              acesso.pode("frota.veiculos_editar", secretaria.id, s.id),
            )?.s.id ?? RAIZ),
      );
      setFiltroDono("");
      setSecretariasVisiveis([]);
      setFiltroOrgao("");
      setObservacoes("");
      setFotoUrl(undefined);
    }
    setImagemParaRecortar(null);
    setConfirmarExclusao(false);
    setErro(null);
    setManutAberta(false);
    setManutAtiva(null);
  });

  // Busca a manutenção ativa quando o veículo está marcado como "manutencao"
  useEffect(() => {
    if (!aberto || modo !== "editar" || !veiculo) return;
    // Fora de manutenção não há o que buscar; o reset acima (que roda quando
    // o veículo muda) já deixou manutAtiva em null.
    if (veiculo.status !== "manutencao") return;
    let vivo = true;
    buscarManutencaoAtiva(veiculo.id)
      .then((m) => {
        if (vivo) setManutAtiva(m);
      })
      .catch((e) => console.error("Falha ao buscar manutenção ativa", e));
    return () => {
      vivo = false;
    };
  }, [aberto, modo, veiculo]);

  async function aoSelecionarFoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCarregandoFoto(true);
    setErro(null);
    try {
      const dataUrl = await lerArquivoComoDataUrl(file);
      setImagemParaRecortar(dataUrl);
    } catch (err) {
      console.error(err);
      setErro("Não foi possível ler a imagem.");
    } finally {
      setCarregandoFoto(false);
      if (inputFotoRef.current) inputFotoRef.current.value = "";
    }
  }

  function aoSalvar() {
    setErro(null);
    const nomeLimpo = nome.trim();
    const placaLimpa = placa.trim().toUpperCase();
    if (!nomeLimpo) {
      setErro("Informe o nome do veículo.");
      return;
    }
    if (!placaLimpa) {
      setErro("Informe a placa.");
      return;
    }
    // Aceita Mercosul (ABC1D23) ou antigo (ABC1234) — só validação leve.
    if (!/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(placaLimpa.replace(/[\s-]/g, ""))) {
      setErro(`Placa "${placaLimpa}" não parece estar em formato válido.`);
      return;
    }
    const placaDuplicada = veiculos.find(
      (v) => v.id !== veiculo?.id && v.placa.toUpperCase() === placaLimpa,
    );
    if (placaDuplicada) {
      setErro(`Já existe um veículo com a placa "${placaLimpa}".`);
      return;
    }

    const base: Veiculo =
      modo === "editar" && veiculo
        ? { ...veiculo }
        : {
            id: `v-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            placa: "",
            modelo: "",
            marca: "",
            ano: new Date().getFullYear(),
            cor: "—",
            cnhExigida: "B",
            secretariaId: secretaria.id,
            superintendenciaId: null,
            status: "disponivel",
            kmAtual: 0,
          };

    // Form usa "nome" como campo único (marca+modelo combinados). Para evitar
    // duplicação no display ("Fiat Fiat Mobi") zeramos marca e gravamos tudo em modelo.
    base.modelo = nomeLimpo;
    base.marca = "";
    base.placa = placaLimpa;
    base.lugares = Math.min(60, Math.max(1, Math.round(Number(lugares) || 5)));
    // Status manual só entre Disponível/Indisponível. "Em uso" (automático) e
    // "Em manutenção" (fluxo próprio) não são sobrescritos por aqui.
    if (status === "disponivel" || status === "indisponivel") {
      base.status = status;
    }
    // Órgão dono escolhido (fallback: secretaria do master). Deve vir ANTES do
    // filtro de compartilhamento (que exclui a dona).
    base.secretariaId =
      secretariaDono && orgaos.some((o) => o.id === secretariaDono)
        ? secretariaDono
        : secretaria.id;
    // Unidade dentro da secretaria dona (nula = frota geral da secretaria).
    const unidadeValida = superintendencias.some(
      (x) => x.id === unidade && x.secretariaId === base.secretariaId,
    );
    base.superintendenciaId = unidadeValida ? unidade : null;
    if (base.superintendenciaId === null && !raizPermitida) {
      setErro("Escolha a unidade a que o veículo pertence.");
      return;
    }
    // Compartilhamento: nunca inclui a própria dona; só ids de órgãos válidos.
    base.secretariasVisiveis = secretariasVisiveis.filter(
      (id) => id !== base.secretariaId && orgaos.some((o) => o.id === id),
    );
    base.observacoes = observacoes.trim() || undefined;
    base.fotoUrl = fotoUrl;

    salvar(base);
    onClose();
  }

  function aoExcluir() {
    if (modo !== "editar" || !veiculo) return;
    remover(veiculo.id);
    onClose();
  }

  return (
    <>
    <Dialog open={aberto} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {modo === "criar"
              ? "Novo veículo"
              : podeSalvar
                ? "Editar veículo"
                : "Veículo"}
          </DialogTitle>
          <DialogDescription>
            {podeSalvar
              ? "Dados do veículo da frota."
              : "Detalhes do veículo (somente leitura)."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Foto */}
          <div className="space-y-2">
            <Label>Foto</Label>
            <div className="relative aspect-video w-full rounded-md border bg-muted/30 overflow-hidden flex items-center justify-center">
              {fotoUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={fotoUrl}
                  alt="Foto do veículo"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-muted-foreground">
                  <Camera className="size-8" />
                  <span className="text-xs">Nenhuma foto</span>
                </div>
              )}
              {carregandoFoto && (
                <div className="absolute inset-0 bg-background/80 flex items-center justify-center">
                  <Loader2 className="size-6 animate-spin" />
                </div>
              )}
              {fotoUrl && !carregandoFoto && podeEditar && (
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  className="absolute top-2 right-2 size-7"
                  onClick={() => setFotoUrl(undefined)}
                  aria-label="Remover foto"
                >
                  <X className="size-4" />
                </Button>
              )}
            </div>
            <input
              ref={inputFotoRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={aoSelecionarFoto}
            />
            {podeEditar && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => inputFotoRef.current?.click()}
                disabled={carregandoFoto}
              >
                <Camera className="size-4" />
                {fotoUrl ? "Trocar foto" : "Adicionar foto"}
              </Button>
            )}
          </div>

          {/* Nome */}
          <div className="space-y-2">
            <Label htmlFor="vf-nome">Nome do veículo</Label>
            <Input
              id="vf-nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex.: Fiat Mobi"
              autoFocus={podeEditar}
              disabled={!podeEditar}
            />
          </div>

          {/* Placa + lugares */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="vf-placa">Placa</Label>
              <Input
                id="vf-placa"
                value={placa}
                onChange={(e) => setPlaca(e.target.value.toUpperCase())}
                placeholder="Ex.: PYT-6155"
                maxLength={10}
                className="uppercase tracking-wide"
                disabled={!podeEditar}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="vf-lugares">Lugares</Label>
              <Input
                id="vf-lugares"
                type="number"
                inputMode="numeric"
                min={1}
                max={60}
                value={lugares}
                onChange={(e) => setLugares(e.target.value)}
                placeholder="5"
                disabled={!podeEditar}
              />
            </div>
          </div>

          {/* Status (só na edição) */}
          {modo === "editar" && (
            <div className="space-y-2">
              <Label>Status</Label>
              {status === "em_uso" || status === "manutencao" ? (
                <div className="flex items-center gap-2 rounded-md border p-2.5 text-sm">
                  <span
                    className={cn(
                      "size-2.5 rounded-full shrink-0",
                      corStatusVeiculo(status),
                    )}
                  />
                  <span className="font-medium">
                    {rotuloStatusVeiculo(status)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {status === "manutencao"
                      ? "— use o botão Manutenção para alterar"
                      : "— viagem em andamento (automático)"}
                  </span>
                </div>
              ) : (
                <div className="flex gap-2">
                  {(["disponivel", "indisponivel"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      disabled={!podeStatus}
                      onClick={() => setStatus(s)}
                      className={cn(
                        "flex flex-1 items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-70",
                        status === s
                          ? "border-primary bg-primary/10 font-medium text-primary"
                          : "border-input hover:bg-muted",
                      )}
                    >
                      <span
                        className={cn(
                          "size-2.5 rounded-full",
                          corStatusVeiculo(s),
                        )}
                      />
                      {rotuloStatusVeiculo(s)}
                    </button>
                  ))}
                </div>
              )}
              {status === "indisponivel" && (
                <p className="text-[11px] text-muted-foreground">
                  Veículos indisponíveis não aparecem para novas reservas.
                </p>
              )}
            </div>
          )}

          {/* Observações */}
          <div className="space-y-2">
            <Label htmlFor="vf-obs">Observações</Label>
            <Textarea
              id="vf-obs"
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              placeholder="Particularidades, restrições, lembretes…"
              rows={3}
              disabled={!podeEditar}
            />
          </div>

          {/* Órgão dono */}
          <div className="space-y-2">
            <Label>Órgão dono (secretaria)</Label>
            <p className="text-xs text-muted-foreground">
              A qual secretaria o veículo pertence. Ela sempre vê e reserva.
            </p>
            <div className="relative">
              <Search className="size-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <Input
                value={filtroDono}
                onChange={(e) => setFiltroDono(e.target.value)}
                disabled={!podeEditar || !podeTrocarDono}
                placeholder="Buscar secretaria pelo nome…"
                className="pl-8"
              />
            </div>
            <div className="max-h-56 overflow-y-auto rounded-md border divide-y">
              {donoFiltrado.length === 0 ? (
                <p className="px-3 py-3 text-sm text-muted-foreground">
                  Nenhuma secretaria encontrada para “{filtroDono.trim()}”.
                </p>
              ) : (
                donoFiltrado.map((o) => {
                  const sel = secretariaDono === o.id;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      disabled={!podeEditar || !podeTrocarDono}
                      onClick={() => {
                        setSecretariaDono(o.id);
                        setUnidade(RAIZ);
                      }}
                      className={cn(
                        "w-full flex items-center gap-2.5 px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-70",
                        sel ? "bg-primary/5" : "hover:bg-muted/60",
                      )}
                    >
                      <span
                        className={cn(
                          "size-4 rounded-full border flex items-center justify-center shrink-0",
                          sel ? "border-primary" : "border-input",
                        )}
                      >
                        {sel && (
                          <span className="size-2 rounded-full bg-primary" />
                        )}
                      </span>
                      <span className="min-w-0">
                        <span
                          className={cn(
                            "block text-sm truncate",
                            sel && "font-medium",
                          )}
                        >
                          {o.nome}
                        </span>
                        {o.sigla && (
                          <span className="block text-[11px] text-muted-foreground truncate">
                            {o.sigla}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Unidade dentro da secretaria */}
          <div className="space-y-2">
            <Label>Unidade</Label>
            <p className="text-xs text-muted-foreground">
              Quem está nesta unidade e abaixo dela vê e reserva. Quem é
              responsável por ela (ou acima) cuida do veículo.
            </p>
            <Select
              value={unidade}
              onValueChange={setUnidade}
              disabled={!podeEditar}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Selecionar unidade..." />
              </SelectTrigger>
              <SelectContent>
                {(raizPermitida || unidade === RAIZ) && (
                  <SelectItem value={RAIZ}>Frota geral da secretaria</SelectItem>
                )}
                {opcoesUnidade.map(({ s, nivel }) => (
                  <SelectItem key={s.id} value={s.id}>
                    {"   ".repeat(nivel)}
                    {s.sigla} — {s.nome}
                  </SelectItem>
                ))}
                {unidade !== RAIZ &&
                  !opcoesUnidade.some(({ s }) => s.id === unidade) && (
                    <SelectItem value={unidade}>
                      {superintendencias.find((x) => x.id === unidade)?.nome ??
                        "Unidade atual"}
                    </SelectItem>
                  )}
              </SelectContent>
            </Select>
          </div>

          {/* Compartilhamento entre secretarias */}
          <div className="space-y-2">
            <Label>Também visível para</Label>
            <p className="text-xs text-muted-foreground">
              A secretaria dona sempre vê. Marque outras secretarias que também
              podem ver e reservar este veículo.
            </p>
            {outrasSecretarias.length === 0 ? (
              <p className="text-xs italic text-muted-foreground">
                Não há outras secretarias cadastradas.
              </p>
            ) : (
              <>
                <div className="relative">
                  <Search className="size-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                  <Input
                    value={filtroOrgao}
                    onChange={(e) => setFiltroOrgao(e.target.value)}
                    disabled={!podeCompartilhar}
                    placeholder="Buscar secretaria pelo nome…"
                    className="pl-8"
                  />
                </div>
                <div className="max-h-56 overflow-y-auto rounded-md border divide-y">
                  {secretariasFiltradas.length === 0 ? (
                    <p className="px-3 py-3 text-sm text-muted-foreground">
                      Nenhuma secretaria encontrada para “{filtroOrgao.trim()}”.
                    </p>
                  ) : (
                    secretariasFiltradas.map((o) => {
                      const ativo = secretariasVisiveis.includes(o.id);
                      return (
                        <button
                          key={o.id}
                          type="button"
                          disabled={!podeCompartilhar}
                          onClick={() => toggleSecretariaVisivel(o.id)}
                          className={cn(
                            "w-full flex items-center gap-2.5 px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-70",
                            ativo ? "bg-primary/5" : "hover:bg-muted/60",
                          )}
                        >
                          <span
                            className={cn(
                              "size-4 rounded border flex items-center justify-center shrink-0",
                              ativo
                                ? "bg-primary border-primary text-primary-foreground"
                                : "border-input",
                            )}
                          >
                            {ativo && <Check className="size-3" />}
                          </span>
                          <span className="min-w-0">
                            <span
                              className={cn(
                                "block text-sm truncate",
                                ativo && "font-medium",
                              )}
                            >
                              {o.nome}
                            </span>
                            {o.sigla && (
                              <span className="block text-[11px] text-muted-foreground truncate">
                                {o.sigla}
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
                {secretariasVisiveis.length > 0 && (
                  <p className="text-[11px] text-muted-foreground">
                    {secretariasVisiveis.length} secretaria
                    {secretariasVisiveis.length === 1 ? "" : "s"} selecionada
                    {secretariasVisiveis.length === 1 ? "" : "s"}.
                  </p>
                )}
              </>
            )}
          </div>

          {/* Ocorrências / Defeitos — ao abrir um carro (qualquer usuário relata). */}
          {modo === "editar" && veiculo && (
            <>
              <div className="border-t pt-3" />
              <DefeitosVeiculo veiculoId={veiculo.id} />
            </>
          )}

          {erro && (
            <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
              <AlertTriangle className="size-4 text-destructive shrink-0 mt-0.5" />
              <p className="text-destructive">{erro}</p>
            </div>
          )}
        </div>

        <DialogFooter className="flex-row sm:justify-between gap-2">
          {modo === "editar" && (podeExcluir || podeGerenciarManutencao) ? (
            confirmarExclusao ? (
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={aoExcluir}
                >
                  Confirmar exclusão
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmarExclusao(false)}
                >
                  Cancelar
                </Button>
              </div>
            ) : (
              <div className="flex gap-1">
                {podeExcluir && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    onClick={() => setConfirmarExclusao(true)}
                  >
                    <Trash2 className="size-4" />
                    Excluir
                  </Button>
                )}
                {podeGerenciarManutencao && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setManutAberta(true)}
                  >
                    <Wrench className="size-4" />
                    {veiculo?.status === "manutencao"
                      ? "Encerrar manutenção"
                      : "Manutenção"}
                  </Button>
                )}
              </div>
            )
          ) : (
            <span />
          )}

          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              {podeSalvar ? "Cancelar" : "Fechar"}
            </Button>
            {podeSalvar && (
              <Button type="button" onClick={aoSalvar}>
                Salvar
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <RecortadorFoto
      imagemSrc={imagemParaRecortar}
      aspecto={16 / 9}
      maxLado={1280}
      titulo="Enquadrar foto do veículo"
      enviarPara="veiculos"
      onConfirmar={(url) => {
        setFotoUrl(url);
        setImagemParaRecortar(null);
      }}
      onCancelar={() => setImagemParaRecortar(null)}
    />

    {modo === "editar" && veiculo && (
      <ManutencaoForm
        veiculo={veiculo}
        aberto={manutAberta}
        manutencaoAtiva={manutAtiva}
        onClose={() => setManutAberta(false)}
        onSucesso={() => {
          setManutAberta(false);
          setManutAtiva(null);
          onClose();
        }}
      />
    )}
    </>
  );
}
