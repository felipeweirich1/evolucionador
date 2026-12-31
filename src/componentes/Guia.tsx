import { For, Show, createSignal } from "solid-js";
import type { Conduta, Guia, Sistema, Valor, Valores } from "../tipos";

export const GRUPO_RX = "Radiografia e classificação";

const ROTULO: Record<Conduta, string> = { conservador: "Conservador", cirúrgico: "Cirúrgico", individualizar: "Individualizar", descritivo: "Descritiva" };
export const Selo = (p: { conduta: Conduta }) => <span class={`selo s-${p.conduta === "cirúrgico" ? "cirurgico" : p.conduta}`}>{ROTULO[p.conduta]}</span>;

const curto = (nome: string) => nome.replace(/\s*\(.*\)$/, "");
/** "Danis-Weber B", mas "Traço e desvio: transversa". */
const rotuloGrau = (s: Sistema, grau: string) => `${curto(s.nome)}${/^(\d|[A-Z])[\w-]*( [IVX]+)?$/.test(grau) && grau.length <= 7 ? " " : ": "}${grau}`;

/** Um grau por sistema: escolher outro do mesmo sistema troca, tocar de novo remove. */
function alternar(atual: string, s: Sistema, grau: string): string {
  const novo = rotuloGrau(s, grau);
  const partes = atual.split("; ").filter(Boolean);
  const outras = partes.filter((x) => !s.graus.some((g) => rotuloGrau(s, g.grau) === x));
  return (partes.includes(novo) ? outras : [...outras, novo]).join("; ");
}

export function TabelaGraus(p: { sistema: Sistema; ativo?: (grau: string) => boolean; escolher?: (grau: string) => void }) {
  return (
    <>
      <Show when={p.sistema.uso}>
        <p class="uso">{p.sistema.uso}</p>
      </Show>
      <ul class="graus">
        <For each={p.sistema.graus}>
          {(g) => {
            const conteudo = (
              <>
                <strong>{g.grau}</strong>
                <span class="descricao">
                  {g.descricao}
                  <Show when={g.porque}>
                    <small>{g.porque}</small>
                  </Show>
                </span>
                <Selo conduta={g.conduta} />
              </>
            );
            return (
              <li>
                <Show when={p.escolher} fallback={<div class="grau">{conteudo}</div>}>
                  <button type="button" class="grau" aria-pressed={p.ativo?.(g.grau)} classList={{ ativo: p.ativo?.(g.grau) }} onClick={() => p.escolher!(g.grau)}>
                    {conteudo}
                  </button>
                </Show>
              </li>
            );
          }}
        </For>
      </ul>
    </>
  );
}

export function Criterios(p: { guia: Guia }) {
  return (
    <>
      <p class="porque">{p.guia.porque}</p>
      <div class="criterios">
        <div>
          <h4>
            <Selo conduta="conservador" />
          </h4>
          <ul>
            <For each={p.guia.conservador}>{(x) => <li>{x}</li>}</For>
          </ul>
        </div>
        <div>
          <h4>
            <Selo conduta="cirúrgico" />
          </h4>
          <ul>
            <For each={p.guia.cirurgico}>{(x) => <li>{x}</li>}</For>
          </ul>
        </div>
      </div>
      <Show when={p.guia.cuidados.length}>
        <h4>Não esquecer</h4>
        <ul class="cuidados">
          <For each={p.guia.cuidados}>{(x) => <li>{x}</li>}</For>
        </ul>
      </Show>
    </>
  );
}

export default function PainelGuia(p: { guia: Guia; valores: Valores; alterar: (id: string, v: Valor) => void }) {
  const [aba, setAba] = createSignal(0);
  const sistema = () => p.guia.sistemas[Math.min(aba(), p.guia.sistemas.length - 1)];
  const texto = () => String(p.valores.classificacao ?? "");

  return (
    <div class="guia">
      <h3>Índice de classificações</h3>
      <div class="chips" role="tablist">
        <For each={p.guia.sistemas}>
          {(s, i) => (
            <button type="button" role="tab" aria-selected={aba() === i()} classList={{ ativo: aba() === i() }} onClick={() => setAba(i())}>
              {s.nome}
            </button>
          )}
        </For>
      </div>
      <TabelaGraus
        sistema={sistema()}
        ativo={(g) => texto().split("; ").includes(rotuloGrau(sistema(), g))}
        escolher={(g) => p.alterar("classificacao", alternar(texto(), sistema(), g))}
      />
      <details open>
        <summary>Conservador ou cirúrgico: como decidir</summary>
        <Criterios guia={p.guia} />
        <p class="uso">Apoio à decisão baseado nos livros citados. A conduta final é do médico que examinou o paciente.</p>
      </details>
    </div>
  );
}
