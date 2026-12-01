"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import type { ReactNode } from "react";
import { useUsuarios } from "@/lib/store/usuarios-context";
import { useOrgaos } from "@/lib/store/orgaos-context";
import { useSuperintendencias } from "@/lib/store/superintendencias-context";
import { useFuncoes } from "@/lib/store/funcoes-context";
import { supabaseBrowser } from "@/lib/supabase/client";
import type {
  Funcao,
  Secretaria,
  Superintendencia,
  Usuario,
} from "@/lib/mock/types";

const STORAGE_KEY = "frota-usuario-ativo-v1";

interface PerfilContextValue {
  usuario: Usuario;
  funcao: Funcao | null;
  secretaria: Secretaria;
  superintendencia: Superintendencia | null;
  /** Troca o usuário "ativo" (modo demonstração / Master visualizando como). */
  setUsuarioId: (id: string) => void;
  todosUsuarios: Usuario[];
  /** true quando há uma sessão Supabase autenticada. */
  logado: boolean;
  /** Encerra a sessão e volta para o login. */
  sair: () => Promise<void>;
}

const PerfilContext = createContext<PerfilContextValue | null>(null);

const FALLBACK_USER: Usuario = {
  id: "fallback",
  nome: "—",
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

function lerUsuarioAtivoLocal(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}
function gravarUsuarioAtivoLocal(id: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, id);
  } catch {
    /* ignore */
  }
}

// O localStorage não avisa mudanças feitas nesta mesma aba; setUsuarioId já
// atualiza o estado local, então não há o que assinar.
const semInscricao = () => () => {};

export function PerfilProvider({ children }: { children: ReactNode }) {
  const { usuarios } = useUsuarios();
  const { orgaos } = useOrgaos();
  const { superintendencias } = useSuperintendencias();
  const { funcoes } = useFuncoes();

  const [usuarioIdEscolhido, setUsuarioIdState] = useState<string | null>(
    null,
  );
  // Seleção persistida (modo demonstração). No servidor e na hidratação vale
  // null; no navegador, o que estiver salvo no localStorage.
  const usuarioIdSalvo = useSyncExternalStore(
    semInscricao,
    lerUsuarioAtivoLocal,
    () => null,
  );
  const usuarioId = usuarioIdEscolhido ?? usuarioIdSalvo;
  const [authUserId, setAuthUserId] = useState<string | null>(null);

  // Sessão autenticada (se houver)
  useEffect(() => {
    let vivo = true;
    supabaseBrowser()
      .auth.getUser()
      .then(({ data }) => {
        if (vivo) setAuthUserId(data.user?.id ?? null);
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, []);

  const setUsuarioId = useCallback((id: string) => {
    setUsuarioIdState(id);
    gravarUsuarioAtivoLocal(id);
  }, []);

  const sair = useCallback(async () => {
    try {
      await supabaseBrowser().auth.signOut();
    } finally {
      if (typeof window !== "undefined") window.location.href = "/login";
    }
  }, []);

  const value = useMemo<PerfilContextValue>(() => {
    // Logado: o perfil é SEMPRE o vinculado à conta — a seleção do modo
    // demonstração (usuarioId/localStorage) é ignorada. Sem sessão, cai no
    // comportamento de demonstração (usuário selecionado ou o primeiro).
    const meuPerfilLogado = authUserId
      ? usuarios.find((u) => u.authUserId === authUserId)
      : undefined;
    const usuario =
      meuPerfilLogado ??
      (usuarioId ? usuarios.find((u) => u.id === usuarioId) : undefined) ??
      usuarios[0] ??
      FALLBACK_USER;
    const funcao = funcoes.find((f) => f.id === usuario.funcaoId) ?? null;
    const secretaria =
      orgaos.find((s) => s.id === usuario.secretariaId) ??
      orgaos[0] ?? { id: "", nome: "—", sigla: "—" };
    const superintendencia = usuario.superintendenciaId
      ? superintendencias.find((s) => s.id === usuario.superintendenciaId) ??
        null
      : null;
    return {
      usuario,
      funcao,
      secretaria,
      superintendencia,
      setUsuarioId,
      todosUsuarios: usuarios,
      logado: !!authUserId,
      sair,
    };
  }, [
    usuarioId,
    usuarios,
    orgaos,
    superintendencias,
    funcoes,
    authUserId,
    setUsuarioId,
    sair,
  ]);

  return (
    <PerfilContext.Provider value={value}>{children}</PerfilContext.Provider>
  );
}

export function usePerfil() {
  const ctx = useContext(PerfilContext);
  if (!ctx) {
    throw new Error("usePerfil precisa estar dentro de <PerfilProvider>");
  }
  return ctx;
}
