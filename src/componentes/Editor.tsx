import { For, Show, createEffect, createMemo, createSignal, on, onCleanup, onMount } from "solid-js";
import { createStore, reconcile } from "solid-js/store";
import Formulario from "./Formulario";
import { alertasAtivos, paraTexto, renderizar } from "../motor";
import { alternarFavorito, favoritos, guardarValores, ultimosValores, valoresPadrao } from "../estado";
import { NOMES_REGIAO, NOMES_TIPO, type Modelo, type Valor, type Valores } from "../tipos";

/** Clipboard API; se o navegador bloquear (comum em PC de hospital), cai no método antigo. */
async function copiarTexto(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const foco = document.activeElement as HTMLElement | null;
    const area = Object.assign(document.createElement("textarea"), { value: texto });
    area.style.cssText = "position:fixed;opacity:0";
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    foco?.focus({ preventScroll: true });
    return ok;
  }
}

export default function Editor(p: { modelo: Modelo; titulo: (id: string) => string; avisar: (msg: string) => void }) {
  const [valores, setValores] = createStore<Valores>(valoresPadrao(p.modelo));
  const [destaque, setDestaque] = createSignal<string | null>(null);

  createEffect(on(() => p.modelo.id, () => setValores(reconcile(valoresPadrao(p.modelo)))));

  const rotulo = createMemo(() => new Map(p.modelo.campos.map((c) => [c.id, c.rotulo])));
  // Cópia simples do store para o motor (o JSON.stringify lê todas as chaves: reatividade completa).
  const segmentos = createMemo(() => renderizar(p.modelo.texto, JSON.parse(JSON.stringify(valores))));
  const alertas = createMemo(() => alertasAtivos(p.modelo, JSON.parse(JSON.stringify(valores))));
  const pendentes = createMemo(() => new Set(segmentos().flatMap((s) => ("p" in s ? [s.p] : []))).size);

  const alterar = (id: string, v: Valor) => {
    setValores(id, Array.isArray(v) ? [...v] : v);
    setDestaque(id);
  };

  const copiar = async () => {
    const texto = paraTexto(segmentos());
    if (!(await copiarTexto(texto))) return p.avisar("Não foi possível copiar: selecione o texto manualmente.");
    guardarValores(p.modelo, JSON.parse(JSON.stringify(valores)));
    p.avisar(pendentes() ? `Copiado com ${pendentes()} campo(s) em branco (___)` : "Copiado! Cole no prontuário.");
  };

  const focarCampo = (id: string) => {
    const el = document.querySelector<HTMLElement>(`[data-campo="${id}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    el?.querySelector<HTMLElement>("input, textarea, button")?.focus({ preventScroll: true });
    setDestaque(id);
  };

  onMount(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") (e.preventDefault(), copiar());
    };
    window.addEventListener("keydown", tecla);
    onCleanup(() => window.removeEventListener("keydown", tecla));
  });

  return (
    <section class="editor">
      <header class="editor-topo">
        <div>
          <div class="trilha">
            {NOMES_TIPO[p.modelo.tipo]} · {NOMES_REGIAO[p.modelo.regiao]}
          </div>
          <h1>{p.modelo.titulo}</h1>
        </div>
        <div class="acoes">
          <button class="icone" title="Favorito" classList={{ ativo: favoritos().includes(p.modelo.id) }} onClick={() => alternarFavorito(p.modelo.id)}>
            ★
          </button>
          <Show when={ultimosValores(p.modelo.id)}>
            <button onClick={() => setValores(reconcile({ ...valoresPadrao(p.modelo), ...ultimosValores(p.modelo.id)! }))} title="Implantes, técnica e anestesia da última descrição copiada. Lado e medidas não são reaproveitados.">Minhas preferências</button>
          </Show>
          <button onClick={() => setValores(reconcile(valoresPadrao(p.modelo)))}>Restaurar padrão</button>
        </div>
      </header>

      <div class="editor-corpo">
        <Formulario modelo={p.modelo} valores={valores} alterar={alterar} />

        <aside class="previa">
          <Show when={alertas().length}>
            <div class="alertas">
              <For each={alertas()}>{(a) => <p>⚠ {a}</p>}</For>
            </div>
          </Show>
          <div class="papel">
            <For each={segmentos()}>
              {(s) =>
                "t" in s ? (
                  <span>{s.t}</span>
                ) : "v" in s ? (
                  <mark classList={{ pulso: destaque() === s.c }} title={rotulo().get(s.c)} onClick={() => focarCampo(s.c)}>
                    {s.v}
                  </mark>
                ) : (
                  <mark class="pendente" onClick={() => focarCampo(s.p)}>
                    {rotulo().get(s.p) ?? s.p}
                  </mark>
                )
              }
            </For>
          </div>
          <div class="barra-copiar">
            <span class="contagem">{pendentes() ? `${pendentes()} campo(s) em branco` : "Pronto para colar"}</span>
            <button class="principal" onClick={copiar}>
              Copiar texto <kbd>⌘/Ctrl ↵</kbd>
            </button>
          </div>
          <Show when={p.modelo.guia?.cirurgias.length}>
            <div class="relacionadas">
              <span>Descrições cirúrgicas</span>
              <For each={p.modelo.guia!.cirurgias}>{(id) => <a href={`#${id}`}>{p.titulo(id)}</a>}</For>
            </div>
          </Show>
          <Show when={p.modelo.referencias.length}>
            <details class="referencias">
              <summary>Base bibliográfica</summary>
              <ul>
                <For each={p.modelo.referencias}>{(r) => <li>{r}</li>}</For>
              </ul>
            </details>
          </Show>
        </aside>
      </div>
    </section>
  );
}
