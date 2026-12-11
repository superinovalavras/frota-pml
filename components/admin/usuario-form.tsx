"use client";

import { useRef, useState } from "react";
import { useAoMudar } from "@/lib/use-ao-mudar";
import {
  AlertTriangle,
  Camera,
  Car,
  CheckCircle2,
  Loader2,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useFuncoes } from "@/lib/store/funcoes-context";
import { useUsuarios } from "@/lib/store/usuarios-context";
import { useOrgaos } from "@/lib/store/orgaos-context";
import { CATEGORIAS_CNH } from "@/lib/formatters";
import { lerArquivoComoDataUrl } from "@/lib/imagem";
import { RecortadorFoto } from "@/components/recortador-foto";
import { useSuperintendencias } from "@/lib/store/superintendencias-context";
import { USUARIO_MASTER_ID } from "@/lib/mock/usuarios";
import { salvarUsuarioAdmin } from "@/app/(dashboard)/admin/actions";
import { useAcesso } from "@/lib/store/acesso-context";
import { usePerfil } from "@/lib/perfil-context";
import type { CategoriaCNH, Usuario } from "@/lib/mock/types";

interface Props {
  aberto: boolean;
  usuario: Usuario | null;
  onClose: () => void;
  /** Função pré-selecionada ao criar um usuário novo (ex.: Motorista,
   *  quando aberto a partir da aba Motoristas). */
  funcaoInicialId?: string;
  /** Dados já preenchidos ao criar (ex.: um pedido de acesso, 0047). */
  inicial?: {
    nome: string;
    email: string;
    cpf?: string;
    masp?: string;
    cargo?: string;
    telefone?: string | null;
    secretariaId?: string | null;
  };
}

const SEM_VALOR = "_none";

export function UsuarioForm({ aberto, usuario, onClose, funcaoInicialId, inicial }: Props) {
  const { funcoesOrdenadas, buscarPorId: buscarFuncao } = useFuncoes();
  const { recarregar, usuarios: todosUsuarios } = useUsuarios();
  const { orgaos } = useOrgaos();
  const { porSecretaria: superintendenciasPorSecretaria } = useSuperintendencias();
  const acesso = useAcesso();
  const { usuario: logado } = usePerfil();
  // Gestor (não Master) só põe pessoas nas unidades que gere e não dá
  // funções de Master nem de Portaria. Quem só tem a permissão avulsa de
  // cadastrar/editar pessoas (0023) também não dá função acima da própria.
  // O servidor confere de novo.
  const restrito = !acesso.ehMaster;
  const permPessoa = usuario ? "nucleo.pessoas_editar" : "nucleo.pessoas_cadastrar";
  const pp = (sec: string, sup: string | null) =>
    acesso.pode(permPessoa, sec, sup);
  const soPermissao = restrito && !acesso.ehResponsavel;
  const orgaosPermitidos = restrito
    ? orgaos.filter(
        (o) =>
          pp(o.id, null) ||
          superintendenciasPorSecretaria(o.id).some((x) =>
            pp(o.id, x.id),
          ),
      )
    : orgaos;
  const funcoesPermitidas = restrito
    ? funcoesOrdenadas.filter(
        (f) =>
          !f.ehMaster &&
          f.nivelAcesso !== "master" &&
          f.nivelAcesso !== "portaria" &&
          (!soPermissao || f.hierarquia >= logado.hierarquia),
      )
    : funcoesOrdenadas;
  const editando = usuario !== null;
  const ehMaster = usuario?.id === USUARIO_MASTER_ID;
  const inputFotoRef = useRef<HTMLInputElement>(null);

  const [nome, setNome] = useState("");
  const [cpf, setCpf] = useState("");
  const [masp, setMasp] = useState("");
  const [email, setEmail] = useState("");
  const [telefone, setTelefone] = useState("");
  const [cargo, setCargo] = useState("");
  const [funcaoId, setFuncaoId] = useState<string>("");
  const [secretariaId, setSecretariaId] = useState<string>("");
  const [superintendenciaId, setSuperintendenciaId] = useState<string>("");
  const [cnhCategoria, setCnhCategoria] = useState<string>("");
  const [cnhNumero, setCnhNumero] = useState("");
  const [cnhValidade, setCnhValidade] = useState("");
  const [fotoUrl, setFotoUrl] = useState<string | undefined>(undefined);
  const [imagemParaRecortar, setImagemParaRecortar] = useState<string | null>(
    null,
  );
  const [carregandoFoto, setCarregandoFoto] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [processando, setProcessando] = useState(false);
  const [senhaNova, setSenhaNova] = useState<string | null>(null);

  useAoMudar([aberto, usuario, funcaoInicialId, inicial], () => {
    if (!aberto) return;
    if (usuario) {
      setNome(usuario.nome);
      setCpf(usuario.cpf);
      setMasp(usuario.masp);
      setEmail(usuario.email);
      setTelefone(usuario.telefone);
      setCargo(usuario.cargo);
      setFuncaoId(usuario.funcaoId);
      setSecretariaId(usuario.secretariaId);
      setSuperintendenciaId(usuario.superintendenciaId ?? "");
      setCnhCategoria(usuario.cnhCategoria ?? "");
      setCnhNumero(usuario.cnhNumero ?? "");
      setCnhValidade(usuario.cnhValidade ?? "");
      setFotoUrl(usuario.fotoUrl);
    } else {
      setNome(inicial?.nome ?? "");
      setCpf(inicial?.cpf ?? "");
      setMasp(inicial?.masp ?? "");
      setEmail(inicial?.email ?? "");
      setTelefone(inicial?.telefone ?? "");
      setCargo(inicial?.cargo ?? "");
      const padrao = funcoesPermitidas.find(
        (f) => !f.sistema && f.nivelAcesso === "servidor",
      );
      setFuncaoId(
        funcaoInicialId ?? padrao?.id ?? funcoesPermitidas[0]?.id ?? "",
      );
      const pedida = orgaosPermitidos.find((o) => o.id === inicial?.secretariaId);
      const sec = pedida?.id ?? orgaosPermitidos[0]?.id ?? "";
      setSecretariaId(sec);
      // Responsável só por uma subdivisão: já começa nela.
      const primeira = restrito && sec && !pp(sec, null)
        ? superintendenciasPorSecretaria(sec).find((x) =>
            pp(sec, x.id),
          )
        : undefined;
      setSuperintendenciaId(primeira?.id ?? "");
      setCnhCategoria("");
      setCnhNumero("");
      setCnhValidade("");
      setFotoUrl(undefined);
    }
    setImagemParaRecortar(null);
    setErro(null);
    setSenhaNova(null);
    setProcessando(false);
    // Só ao abrir: as listas permitidas mudam de identidade a cada render.
  });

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

  const iniciais = (nome || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();

  const funcaoSelecionada = buscarFuncao(funcaoId);
  const supDoOrgao = superintendenciasPorSecretaria(secretariaId).filter(
    (s) => !restrito || pp(secretariaId, s.id),
  );
  const podeRaiz = !restrito || pp(secretariaId, null);

  // Se trocar de órgão e a superintendência atual não pertencer mais ao órgão,
  // limpa para evitar registro órfão.
  // Feito durante o render (e não num effect): depois de limpar, a condição
  // deixa de valer, então o ajuste acontece uma vez só.
  if (
    superintendenciaId &&
    !supDoOrgao.some((s) => s.id === superintendenciaId)
  ) {
    setSuperintendenciaId("");
  }

  async function aoSalvar() {
    setErro(null);
    const nomeLimpo = nome.trim();
    if (!nomeLimpo) {
      setErro("Informe o nome completo.");
      return;
    }
    if (!funcaoId) {
      setErro("Selecione uma função.");
      return;
    }
    if (
      restrito &&
      !pp(secretariaId, superintendenciaId || null)
    ) {
      setErro("Escolha uma unidade da sua equipe.");
      return;
    }
    if (!secretariaId) {
      setErro("Selecione um órgão.");
      return;
    }
    const f = buscarFuncao(funcaoId);
    if (f?.ehMotorista && !cnhCategoria) {
      setErro("Motoristas precisam ter categoria de CNH informada.");
      return;
    }
    // Validações leves de formato (dígitos / quantidade mínima)
    const cpfDigitos = cpf.replace(/\D/g, "");
    if (cpfDigitos && cpfDigitos.length !== 11) {
      setErro("CPF deve ter 11 dígitos (ou ficar em branco).");
      return;
    }
    const maspDigitos = masp.replace(/\D/g, "");
    if (masp.trim() && maspDigitos.length < 3) {
      setErro("MASP inválido.");
      return;
    }
    if (!email.trim()) {
      setErro(
        "Informe o e-mail — é por ele que a pessoa acessa o sistema (login e senha).",
      );
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErro("Email inválido.");
      return;
    }
    // Dedup soft: avisa se CPF/MASP/email coincide com outro usuário
    const conflito = todosUsuarios.find(
      (u) =>
        u.id !== usuario?.id &&
        ((cpfDigitos && u.cpf.replace(/\D/g, "") === cpfDigitos) ||
          (maspDigitos && u.masp.replace(/\D/g, "") === maspDigitos) ||
          (email.trim() &&
            u.email.toLowerCase() === email.trim().toLowerCase())),
    );
    if (conflito) {
      setErro(
        `Já existe um usuário (${conflito.nome}) com o mesmo CPF, MASP ou email.`,
      );
      return;
    }

    const base: Usuario = usuario
      ? { ...usuario }
      : {
          id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          nome: "",
          cpf: "",
          masp: "",
          email: "",
          cargo: "",
          funcaoId: "",
          perfil: "servidor",
          hierarquia: 999,
          secretariaId: "",
          superintendenciaId: null,
          telefone: "",
        };

    base.nome = nomeLimpo;
    base.cpf = cpf.trim();
    base.masp = masp.trim();
    base.email = email.trim();
    base.telefone = telefone.trim();
    base.cargo = cargo.trim();
    base.funcaoId = funcaoId;
    base.secretariaId = secretariaId;
    base.superintendenciaId = superintendenciaId || null;
    base.cnhCategoria = cnhCategoria
      ? (cnhCategoria as CategoriaCNH)
      : undefined;
    base.cnhNumero = cnhNumero.trim() || undefined;
    base.cnhValidade = cnhValidade || undefined;
    base.fotoUrl = fotoUrl;

    setProcessando(true);
    try {
      const r = await salvarUsuarioAdmin(base);
      if (!r.ok) {
        setErro(r.erro);
        return;
      }
      await recarregar();
      if (r.senhaInicial) {
        // Conta de login criada — mostra a senha inicial pro Master repassar.
        setSenhaNova(r.senhaInicial);
      } else {
        onClose();
      }
    } catch {
      setErro("Falha ao salvar. Verifique a conexão e tente de novo.");
    } finally {
      setProcessando(false);
    }
  }

  return (
    <>
    <Dialog open={aberto} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {editando ? "Editar pessoa" : "Nova pessoa"}
          </DialogTitle>
          <DialogDescription>
            Os campos com * são obrigatórios. A CNH é opcional: sem ela, a
            pessoa entra no sistema, mas para reservar um carro precisa
            escolher um motorista.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          {/* Foto de perfil */}
          <div className="md:col-span-2 flex items-center gap-4">
            <Avatar className="size-20 ring-2 ring-border">
              {fotoUrl && <AvatarImage src={fotoUrl} alt={nome} />}
              <AvatarFallback className="bg-primary/10 text-primary text-lg font-semibold">
                {iniciais}
              </AvatarFallback>
            </Avatar>
            <div className="flex flex-col gap-2">
              <input
                ref={inputFotoRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={aoSelecionarFoto}
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => inputFotoRef.current?.click()}
                  disabled={carregandoFoto}
                >
                  {carregandoFoto ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Camera className="size-4" />
                  )}
                  {fotoUrl ? "Trocar foto" : "Adicionar foto"}
                </Button>
                {fotoUrl && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setFotoUrl(undefined)}
                  >
                    <X className="size-4" />
                    Remover
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Após escolher, você poderá enquadrar (posicionar e dar zoom).
              </p>
            </div>
          </div>

          <div className="md:col-span-2 space-y-2">
            <Label htmlFor="uf-nome">Nome completo <span className="text-destructive">*</span></Label>
            <Input
              id="uf-nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              autoFocus
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="uf-cpf">CPF</Label>
            <Input
              id="uf-cpf"
              value={cpf}
              onChange={(e) => setCpf(e.target.value)}
              inputMode="numeric"
              maxLength={14}
              placeholder="000.000.000-00"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="uf-masp">MASP</Label>
            <Input
              id="uf-masp"
              value={masp}
              onChange={(e) => setMasp(e.target.value)}
              inputMode="numeric"
              maxLength={12}
            />
          </div>

          <div className="space-y-2 md:col-span-2">
            <Label htmlFor="uf-email">
              Email institucional <span className="text-destructive">*</span>
            </Label>
            <Input
              id="uf-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="usuario@lavras.mg.gov.br"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="uf-tel">Telefone</Label>
            <Input
              id="uf-tel"
              value={telefone}
              onChange={(e) => setTelefone(e.target.value)}
              placeholder="(35) 99999-0000"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="uf-cargo">Cargo</Label>
            <Input
              id="uf-cargo"
              value={cargo}
              onChange={(e) => setCargo(e.target.value)}
              placeholder="Ex.: Auditor Fiscal Municipal"
            />
          </div>

          <Separator className="md:col-span-2" />

          <div className="space-y-2 min-w-0">
            <Label>Secretaria</Label>
            <Select
              value={secretariaId}
              onValueChange={setSecretariaId}
              disabled={ehMaster}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Selecionar..." />
              </SelectTrigger>
              <SelectContent>
                {orgaosPermitidos.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.sigla} — {s.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2 min-w-0">
            <Label>Unidade (opcional)</Label>
            <Select
              value={superintendenciaId || SEM_VALOR}
              onValueChange={(v) =>
                setSuperintendenciaId(v === SEM_VALOR ? "" : v)
              }
              disabled={supDoOrgao.length === 0}
            >
              <SelectTrigger className="w-full">
                <SelectValue
                  placeholder={
                    supDoOrgao.length === 0
                      ? "Sem superintendências"
                      : "—"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {podeRaiz && (
                  <SelectItem value={SEM_VALOR}>
                    — Sem superintendência —
                  </SelectItem>
                )}
                {supDoOrgao.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.sigla} — {s.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2 md:col-span-2 min-w-0">
            <Label>Função</Label>
            <Select
              value={funcaoId}
              onValueChange={setFuncaoId}
              disabled={ehMaster}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Selecionar..." />
              </SelectTrigger>
              <SelectContent>
                {funcoesPermitidas.map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    {f.hierarquia}. {f.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {funcaoSelecionada?.ehMotorista && (
              <p className="text-xs text-primary flex items-center gap-1">
                <Car className="size-3" />
                Esta pessoa será listada como motorista disponível para reservas.
              </p>
            )}
          </div>

          <Separator className="md:col-span-2" />

          <div className="md:col-span-2">
            <h3 className="text-sm font-medium mb-1">
              Carteira de motorista (opcional)
            </h3>
            <p className="text-xs text-muted-foreground mb-3">
              Necessária para motoristas e para servidores que vão dirigir
              veículos da frota.
            </p>
          </div>

          <div className="space-y-2 min-w-0">
            <Label>Categoria</Label>
            <Select
              value={cnhCategoria || SEM_VALOR}
              onValueChange={(v) =>
                setCnhCategoria(v === SEM_VALOR ? "" : v)
              }
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="—" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SEM_VALOR}>— Sem CNH —</SelectItem>
                {CATEGORIAS_CNH.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="uf-cnhnum">Número da CNH</Label>
            <Input
              id="uf-cnhnum"
              value={cnhNumero}
              onChange={(e) => setCnhNumero(e.target.value)}
              disabled={!cnhCategoria}
            />
          </div>

          <div className="space-y-2 md:col-span-2">
            <Label htmlFor="uf-cnhval">Validade</Label>
            <Input
              id="uf-cnhval"
              type="date"
              value={cnhValidade}
              onChange={(e) => setCnhValidade(e.target.value)}
              disabled={!cnhCategoria}
            />
          </div>
        </div>

        {erro && (
          <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
            <AlertTriangle className="size-4 text-destructive shrink-0 mt-0.5" />
            <p className="text-destructive">{erro}</p>
          </div>
        )}

        {senhaNova && (
          <div className="flex items-start gap-2 rounded-md border border-primary/30 bg-primary/5 p-3 text-sm">
            <CheckCircle2 className="size-4 text-primary shrink-0 mt-0.5" />
            <div>
              <p className="font-medium">Conta de login criada!</p>
              <p className="text-muted-foreground mt-0.5">
                Senha inicial:{" "}
                <span className="font-mono font-semibold text-foreground">
                  {senhaNova}
                </span>
                . Anote agora, ela não aparece de novo. No primeiro acesso, a
                pessoa cria a própria senha.
              </p>
            </div>
          </div>
        )}

        <DialogFooter>
          {senhaNova ? (
            <Button onClick={onClose}>Concluir</Button>
          ) : (
            <>
              <Button
                variant="outline"
                onClick={onClose}
                disabled={processando}
              >
                Cancelar
              </Button>
              <Button onClick={aoSalvar} disabled={processando}>
                {processando && <Loader2 className="size-4 animate-spin" />}
                Salvar
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <RecortadorFoto
      imagemSrc={imagemParaRecortar}
      aspecto={1}
      maxLado={512}
      formato="round"
      titulo="Enquadrar foto de perfil"
      enviarPara="perfis"
      onConfirmar={(url) => {
        setFotoUrl(url);
        setImagemParaRecortar(null);
      }}
      onCancelar={() => setImagemParaRecortar(null)}
    />
    </>
  );
}
