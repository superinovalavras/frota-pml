import { useState } from "react";

/**
 * Roda `aoMudar` durante o render na montagem e sempre que algum valor de
 * `deps` mudar (comparação com Object.is, como nas dependências de um effect).
 *
 * É o jeito recomendado pelo React de ajustar estado quando uma prop muda
 * (ex.: limpar os campos de um formulário ao abrir), sem o render extra e o
 * "pisca" de um useEffect que chama setState:
 * https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
 *
 * `aoMudar` só deve atualizar estado do próprio componente.
 */
export function useAoMudar(deps: readonly unknown[], aoMudar: () => void) {
  const [anteriores, setAnteriores] = useState<readonly unknown[] | null>(
    null,
  );
  if (
    anteriores === null ||
    anteriores.length !== deps.length ||
    deps.some((v, i) => !Object.is(v, anteriores[i]))
  ) {
    setAnteriores(deps);
    aoMudar();
  }
}
