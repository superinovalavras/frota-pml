/**
 * As quatro telas do rodízio da TV (docs/modulos/tv.md §4), desenhadas no
 * palco de 1920×1080. Só mostram; os números vêm de lib/tv/calculos.ts.
 */
import type { EntregaTv, EvolucaoTv, FrotaTv, SemanaTv } from "@/lib/tv/calculos";
import { primeiroNome } from "@/lib/tv/calculos";
import { andamentoSemana, intervaloTexto } from "@/lib/sprint/dominio";
import { formatHora } from "@/lib/formatters";
import type { Agendamento, Usuario, Veiculo } from "@/lib/mock/types";
import s from "./tv.module.css";

const SIMBOLO_SPRINTS = "/marca/sprints-simbolo.svg";
const SIMBOLO_FROTA = "/marca/frota-simbolo.svg";

function Cabecalho({ icone, titulo, sub }: { icone: string; titulo: string; sub?: string }) {
  return (
    <div className={s.cab}>
      <img src={icone} alt="" />
      <h1>{titulo}</h1>
      {sub && <span className={s.sub}>{sub}</span>}
    </div>
  );
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

// ---------------------------------------------------------------------
// Sprint – semana (até 3 sprints lado a lado)
// ---------------------------------------------------------------------
export function TelaSemana({ sprints }: { sprints: SemanaTv[] }) {
  const mesmaSemana = sprints.every((x) => x.inicio === sprints[0].inicio && x.fim === sprints[0].fim);
  const sub = mesmaSemana
    ? `${intervaloTexto(sprints[0].inicio, sprints[0].fim)} · ${andamentoSemana(sprints[0])}`
    : undefined;
  // Uma sprint só: números à esquerda e o que vence à direita.
  const sozinha = sprints.length === 1;
  return (
    <>
      <Cabecalho icone={SIMBOLO_SPRINTS} titulo="Compromisso do período" sub={sub} />
      <div className={s.colunas} style={{ gridTemplateColumns: `repeat(${sozinha ? 2 : sprints.length}, 1fr)` }}>
        {sprints.map((x) => {
          const total = Math.max(x.compromisso, 1);
          const pct = (n: number) => `${(n / total) * 100}%`;
          return (
            <div key={x.id} className={s.col}>
              <div className={s.sprintNome}>{x.nome}</div>
              {!mesmaSemana && (
                <div className={s.sprintSemana}>
                  {intervaloTexto(x.inicio, x.fim)} · {andamentoSemana(x)}
                </div>
              )}
              <div className={s.grande}>
                {x.entregues} <small>de {x.compromisso}</small>
              </div>
              <div className={s.grandeRotulo}>compromissos entregues</div>
              <div
                className={s.barra}
                role="img"
                aria-label={`${x.entregues} entregues, ${x.noPrazo} no prazo, ${x.atrasadas} atrasados`}
              >
                <span style={{ width: pct(x.entregues), background: "var(--entregue)" }} />
                <span style={{ width: pct(x.noPrazo), background: "var(--prazo)" }} />
                <span style={{ width: pct(x.atrasadas), background: "var(--atrasado)" }} />
              </div>
              <div className={s.legenda}>
                <span><i className={s.ponto} style={{ background: "var(--entregue)" }} /><b>{x.entregues}</b> {x.entregues === 1 ? "entregue" : "entregues"}</span>
                <span><i className={s.ponto} style={{ background: "var(--prazo)" }} /><b>{x.noPrazo}</b> no prazo</span>
                <span><i className={s.ponto} style={{ background: "var(--atrasado)" }} /><b>{x.atrasadas}</b> {x.atrasadas === 1 ? "atrasado" : "atrasados"}</span>
              </div>
              {!sozinha && <Vencem itens={x.vencem} max={3} />}
            </div>
          );
        })}
        {sozinha && (
          <div className={s.col}>
            <div className={s.h2}>Vencem hoje e amanhã</div>
            {sprints[0].vencem.length ? (
              <Vencem itens={sprints[0].vencem} max={6} semMargem />
            ) : (
              <p className={s.vazioTexto}>Nada vencendo hoje nem amanhã.</p>
            )}
          </div>
        )}
      </div>
    </>
  );
}

function Vencem({ itens, max, semMargem }: { itens: SemanaTv["vencem"]; max: number; semMargem?: boolean }) {
  if (!itens.length) return null;
  return (
    <ul className={`${s.lista} ${semMargem ? "" : s.vencem}`}>
      {itens.slice(0, max).map((v, i) => (
        <li key={i}>
          <div className={s.itemTitulo}>
            <span className={`${s.etiqueta} ${v.quando === "hoje" ? s.etiquetaHoje : ""}`}>
              {v.quando === "hoje" ? "Vence hoje" : "Amanhã"}
            </span>
            {v.titulo}
          </div>
        </li>
      ))}
      {itens.length > max && (
        <li className={s.itemMeta}>e mais {plural(itens.length - max, "tarefa", "tarefas")} vencendo</li>
      )}
    </ul>
  );
}

// ---------------------------------------------------------------------
// Sprint – evolução
// ---------------------------------------------------------------------
export function TelaEvolucao({ dados }: { dados: EvolucaoTv }) {
  return (
    <>
      <Cabecalho icone={SIMBOLO_SPRINTS} titulo="Como estamos indo" sub={dados.nome} />
      <div className={s.colunas} style={{ gridTemplateColumns: dados.grupos.length ? "1.35fr 1fr" : "1fr" }}>
        <div className={s.col}>
          <div className={s.h2}>Entregas por semana</div>
          <GraficoSemanas semanas={dados.semanas} largura={dados.grupos.length ? 960 : 1700} />
        </div>
        {dados.grupos.length > 0 && (
          <div className={s.col}>
            <div className={s.h2}>Entregas por {dados.rotuloGrupo} · 90 dias</div>
            <GraficoGrupos grupos={dados.grupos} />
          </div>
        )}
      </div>
    </>
  );
}

function GraficoSemanas({ semanas, largura }: { semanas: EvolucaoTv["semanas"]; largura: number }) {
  const W = largura, H = 560, base = 500, topo = 56;
  const max = Math.max(...semanas.map((x) => x.total), 1);
  const passo = W / semanas.length, larg = passo * 0.62;
  return (
    <svg width={W} height={H} role="img" aria-label="Entregas nas últimas 12 semanas">
      <line x1={0} x2={W} y1={base} y2={base} stroke="#B7C6DA" strokeWidth={2} />
      {semanas.map((v, i) => {
        const alt = (v.total / max) * (base - topo);
        const x = i * passo + (passo - larg) / 2;
        const y = base - alt;
        const atual = i === semanas.length - 1;
        return (
          <g key={i}>
            {v.total > 0 && <rect x={x} y={y} width={larg} height={alt} rx={6} fill={atual ? "#003366" : "#8FB3E0"} />}
            <text x={x + larg / 2} y={y - 14} textAnchor="middle" fontSize={atual ? 34 : 26} fontWeight={700} fill={atual ? "#003366" : "#4A5D78"}>
              {v.total}
            </text>
            <text x={x + larg / 2} y={base + 40} textAnchor="middle" fontSize={24} fill="#4A5D78">
              {v.rotulo}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function GraficoGrupos({ grupos }: { grupos: EvolucaoTv["grupos"] }) {
  const W = 620, linha = 100;
  const max = Math.max(...grupos.map((g) => g.total), 1);
  return (
    <svg width={W} height={grupos.length * linha} role="img" aria-label="Entregas nos últimos 90 dias">
      {grupos.map((g, i) => {
        const y = i * linha;
        const w = Math.max((g.total / max) * (W - 90), 6);
        return (
          <g key={g.nome}>
            <text x={0} y={y + 30} fontSize={30} fontWeight={600} fill="#0F2340">
              {g.nome.length > 32 ? `${g.nome.slice(0, 31)}…` : g.nome}
            </text>
            <rect x={0} y={y + 46} width={w} height={34} rx={6} fill={i === 0 ? "#003366" : "#8FB3E0"} />
            <text x={w + 16} y={y + 74} fontSize={30} fontWeight={700} fill="#003366">
              {g.total}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

// ---------------------------------------------------------------------
// Sprint – entregues
// ---------------------------------------------------------------------
export function TelaEntregues({ itens, sprints }: { itens: EntregaTv[]; sprints: number }) {
  return (
    <>
      <Cabecalho
        icone={SIMBOLO_SPRINTS}
        titulo="Últimas entregas"
        sub={sprints > 1 ? `de ${plural(sprints, "sprint", "sprints")}` : undefined}
      />
      <ul className={s.entregues}>
        {itens.map((e) => (
          <li key={e.id}>
            <span className={s.ok}>
              <svg width={30} height={30} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M20 6 9 17l-5-5" />
              </svg>
            </span>
            <div>
              <div className={s.itemTitulo}>{e.titulo}</div>
              <div className={s.itemMeta}>{e.meta}</div>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

// ---------------------------------------------------------------------
// Frota – hoje
// ---------------------------------------------------------------------
function nomeVeiculo(v: Veiculo): string {
  return v.modelo || v.marca || "Veículo";
}

export function TelaFrota({
  dados,
  condutor,
  comNomes,
  agora,
}: {
  dados: FrotaTv;
  /** Hora de referência (ms), para dizer se a volta já passou. */
  agora: number;
  condutor: (a: Agendamento) => Usuario | undefined;
  comNomes: boolean;
}) {
  const naRua = dados.naRua.slice(0, 5);
  const proximas = dados.proximas.slice(0, 5);
  return (
    <>
      <Cabecalho icone={SIMBOLO_FROTA} titulo="Frota hoje" />
      <div className={s.colunas} style={{ gridTemplateColumns: "1.3fr 1fr .7fr" }}>
        <div className={s.col}>
          <div className={s.h2}>Na rua agora</div>
          {naRua.length === 0 ? (
            <p className={s.vazioTexto}>Nenhum carro na rua agora.</p>
          ) : (
            <ul className={s.lista}>
              {naRua.map(({ ag, veiculo }) => {
                const nome = comNomes ? primeiroNome(condutor(ag)?.nome) : "";
                const atrasado = new Date(ag.fim).getTime() < agora;
                return (
                  <li key={ag.id}>
                    <div className={s.itemTitulo}>
                      {nomeVeiculo(veiculo)}
                      {veiculo.placa && <span className={s.placa}>{veiculo.placa}</span>}
                    </div>
                    <div className={s.itemMeta}>
                      {[ag.destino, nome && `com ${nome}`].filter(Boolean).join(" · ")}
                      {" · "}
                      {atrasado ? "devia voltar " : "volta "}
                      <span className={s.volta}>{formatHora(ag.fim)}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {dados.naRua.length > naRua.length && (
            <p className={s.itemMeta}>e mais {dados.naRua.length - naRua.length} na rua</p>
          )}
        </div>
        <div className={s.col}>
          <div className={s.h2}>Próximas saídas</div>
          {proximas.length === 0 ? (
            <p className={s.vazioTexto}>Nenhuma saída prevista para o resto de hoje.</p>
          ) : (
            <ul className={s.lista}>
              {proximas.map(({ ag, veiculo }) => (
                <li key={ag.id} className={s.horaItem}>
                  <span className={s.h}>{ag.diaTodo ? "Dia" : formatHora(ag.inicio)}</span>
                  <div>
                    <div className={s.itemTitulo}>{nomeVeiculo(veiculo)}</div>
                    <div className={s.itemMeta}>{ag.destino || "Destino não informado"}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={s.col}>
          <div className={s.h2}>Livres agora</div>
          <div className={s.numeroLivre}>{dados.livres}</div>
          <div className={s.grandeRotulo}>de {plural(dados.total, "veículo", "veículos")}</div>
          {dados.manutencao > 0 && (
            <div className={s.itemMeta} style={{ marginTop: 32 }}>
              {dados.manutencao} em manutenção
            </div>
          )}
        </div>
      </div>
    </>
  );
}
