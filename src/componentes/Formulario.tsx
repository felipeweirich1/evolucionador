import { For, Match, Show, Switch, createMemo } from "solid-js";
import PainelGuia, { GRUPO_RX } from "./Guia";
import { satisfaz } from "../motor";
import type { Campo, Modelo, Valor, Valores } from "../tipos";

interface Props {
  modelo: Modelo;
  valores: Valores;
  alterar: (id: string, v: Valor) => void;
}

export default function Formulario(p: Props) {
  const grupos = createMemo(() => {
    const mapa = new Map<string, Campo[]>();
    for (const c of p.modelo.campos) {
      const g = c.grupo ?? "Geral";
      mapa.set(g, [...(mapa.get(g) ?? []), c]);
    }
    return [...mapa.entries()];
  });

  return (
    <form class="formulario" onSubmit={(e) => e.preventDefault()} autocomplete="off">
      <For each={grupos()}>
        {([nome, campos]) => (
          <fieldset>
            <legend>{nome}</legend>
            <For each={campos}>
              {(c) => (
                <Show when={!c.mostrar || satisfaz(c.mostrar, p.valores)}>
                  <CampoUI campo={c} valor={p.valores[c.id]} alterar={(v) => p.alterar(c.id, v)} />
                </Show>
              )}
            </For>
            <Show when={nome === GRUPO_RX && p.modelo.guia}>
              <PainelGuia guia={p.modelo.guia!} valores={p.valores} alterar={p.alterar} />
            </Show>
          </fieldset>
        )}
      </For>
    </form>
  );
}

function CampoUI(p: { campo: Campo; valor: Valor | undefined; alterar: (v: Valor) => void }) {
  const c = p.campo;
  const id = `campo-${c.id}`;
  const lista = () => (Array.isArray(p.valor) ? p.valor : []);
  const vazio = () => p.valor === "" || p.valor === undefined || (Array.isArray(p.valor) && !p.valor.length);

  return (
    <div class="campo" classList={{ vazio: vazio() && !c.opcional && c.tipo !== "sim_nao" }} data-campo={c.id}>
      <label for={id}>
        {c.rotulo}
        <Show when={c.unidade}><span class="unidade">{c.unidade}</span></Show>
      </label>
      <Switch>
        <Match when={c.tipo === "escolha"}>
          <div class="chips" role="radiogroup" id={id}>
            <For each={c.opcoes}>
              {(o) => (
                <button type="button" role="radio" aria-checked={p.valor === o} classList={{ ativo: p.valor === o }} onClick={() => p.alterar(o)}>
                  {o}
                </button>
              )}
            </For>
          </div>
        </Match>
        <Match when={c.tipo === "multi"}>
          <div class="chips" id={id}>
            <For each={c.opcoes}>
              {(o) => (
                <button
                  type="button"
                  aria-pressed={lista().includes(o)}
                  classList={{ ativo: lista().includes(o) }}
                  onClick={() => p.alterar(lista().includes(o) ? lista().filter((x) => x !== o) : c.opcoes!.filter((x) => x === o || lista().includes(x)))}
                >
                  {o}
                </button>
              )}
            </For>
          </div>
        </Match>
        <Match when={c.tipo === "sim_nao"}>
          <button type="button" id={id} role="switch" aria-checked={!!p.valor} class="interruptor" classList={{ ligado: !!p.valor }} onClick={() => p.alterar(!p.valor)}>
            <span />
            {p.valor ? "Sim" : "Não"}
          </button>
        </Match>
        <Match when={c.tipo === "area"}>
          <textarea id={id} rows={3} value={String(p.valor ?? "")} placeholder={c.dica} onInput={(e) => p.alterar(e.currentTarget.value)} />
        </Match>
        <Match when={c.tipo === "numero" || c.tipo === "texto"}>
          <input
            id={id}
            type="text"
            inputmode={c.tipo === "numero" ? "decimal" : "text"}
            value={String(p.valor ?? "")}
            placeholder={c.dica ?? ""}
            onInput={(e) => {
              const v = e.currentTarget.value;
              p.alterar(c.tipo === "numero" && v.trim() !== "" && !isNaN(Number(v.replace(",", "."))) ? Number(v.replace(",", ".")) : v);
            }}
          />
          <Show when={c.sugestoes?.length}>
            <div class="chips sugestoes">
              <For each={c.sugestoes}>
                {(s) => (
                  <button type="button" classList={{ ativo: String(p.valor) === String(s) }} onClick={() => p.alterar(s)}>
                    {String(s)}
                  </button>
                )}
              </For>
            </div>
          </Show>
        </Match>
      </Switch>
    </div>
  );
}
