import { For, Show, createEffect, createMemo, createSignal, onMount } from "solid-js";
import { buscar } from "../motor";
import { recentes } from "../estado";
import { NOMES_TIPO, type Modelo } from "../tipos";

interface Props {
  modelos: Modelo[];
  abrir: (id: string) => void;
  fechar: () => void;
}

/** Paleta de comandos (Ctrl/⌘+K): busca aproximada no motor WASM. */
export default function Paleta(p: Props) {
  const [consulta, setConsulta] = createSignal("");
  const [indice, setIndice] = createSignal(0);
  let entrada!: HTMLInputElement;
  let lista!: HTMLUListElement;
  const porId = createMemo(() => new Map(p.modelos.map((m) => [m.id, m])));

  const resultados = createMemo(() => {
    const q = consulta().trim();
    if (!q) {
      const r = recentes().map((id) => porId().get(id)).filter(Boolean) as Modelo[];
      return [...r, ...p.modelos.filter((m) => !r.includes(m))];
    }
    return buscar(q).map((a) => porId().get(a.id)!).filter(Boolean);
  });

  createEffect(() => {
    consulta();
    setIndice(0);
  });
  createEffect(() => lista?.children[indice()]?.scrollIntoView({ block: "nearest" }));
  onMount(() => entrada.focus());

  const tecla = (e: KeyboardEvent) => {
    const n = resultados().length;
    if (e.key === "ArrowDown") (e.preventDefault(), setIndice((i) => (i + 1) % Math.max(n, 1)));
    else if (e.key === "ArrowUp") (e.preventDefault(), setIndice((i) => (i - 1 + n) % Math.max(n, 1)));
    else if (e.key === "Enter" && resultados()[indice()]) p.abrir(resultados()[indice()].id);
    else if (e.key === "Escape") p.fechar();
  };

  return (
    <div class="veu" onClick={(e) => e.target === e.currentTarget && p.fechar()}>
      <div class="paleta" role="dialog" aria-label="Buscar modelo">
        <input ref={entrada} placeholder="Buscar modelo… (ex.: dhs, rádio, entorse, receita)" value={consulta()} onInput={(e) => setConsulta(e.currentTarget.value)} onKeyDown={tecla} />
        <ul ref={lista}>
          <For each={resultados()}>
            {(m, i) => (
              <li classList={{ ativo: i() === indice() }} onMouseMove={() => setIndice(i())} onClick={() => p.abrir(m.id)}>
                <span class={`etiqueta t-${m.tipo}`}>{NOMES_TIPO[m.tipo]}</span>
                <span class="titulo">{m.titulo}</span>
                <Show when={!consulta() && recentes().includes(m.id)}><span class="recente">recente</span></Show>
              </li>
            )}
          </For>
          <Show when={!resultados().length}><li class="nada">Nenhum modelo encontrado.</li></Show>
        </ul>
        <footer>↑↓ navegar · Enter abrir · Esc fechar</footer>
      </div>
    </div>
  );
}
