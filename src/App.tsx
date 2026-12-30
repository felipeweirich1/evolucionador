import { For, Show, Suspense, createMemo, createSignal, lazy, onCleanup, onMount } from "solid-js";
import modelos from "virtual:modelos";
import Editor from "./componentes/Editor";
import Paleta from "./componentes/Paleta";
import { favoritos, marcarRecente } from "./estado";
import { NOMES_REGIAO, NOMES_TIPO, type Modelo, type TipoModelo } from "./tipos";

const Esqueleto3D = lazy(() => import("./anatomia/Esqueleto3D"));

const ORDEM: TipoModelo[] = ["cirurgia", "evolucao", "pronto-socorro", "ambulatorio", "receita"];

export default function App() {
  const porId = new Map(modelos.map((m) => [m.id, m]));
  const [atual, setAtual] = createSignal<Modelo | null>(porId.get(location.hash.slice(1)) ?? null);
  const [paleta, setPaleta] = createSignal(false);
  const [regiao, setRegiao] = createSignal<string | null>(null);
  const [pairando, setPairando] = createSignal<string | null>(null);
  const [aviso, setAviso] = createSignal<string | null>(null);

  const regioesAtivas = new Set(modelos.map((m) => m.regiao));
  const filtrados = createMemo(() => (regiao() ? modelos.filter((m) => m.regiao === regiao() || m.regiao === "geral") : modelos));
  const porTipo = createMemo(() => ORDEM.map((t) => [t, filtrados().filter((m) => m.tipo === t)] as const).filter(([, l]) => l.length));

  const abrir = (id: string) => {
    const m = porId.get(id);
    if (!m) return;
    setAtual(m);
    setPaleta(false);
    marcarRecente(id);
    history.replaceState(null, "", "#" + id);
    document.querySelector(".conteudo")?.scrollTo({ top: 0 });
  };
  const inicio = () => {
    setAtual(null);
    history.replaceState(null, "", location.pathname);
  };

  let tempoAviso = 0;
  const avisar = (msg: string) => {
    setAviso(msg);
    clearTimeout(tempoAviso);
    tempoAviso = window.setTimeout(() => setAviso(null), 2600);
  };

  onMount(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") (e.preventDefault(), setPaleta((v) => !v));
      else if (e.key === "Escape" && !paleta() && atual()) inicio();
    };
    const hash = () => (location.hash.length > 1 ? abrir(location.hash.slice(1)) : setAtual(null));
    window.addEventListener("keydown", tecla);
    window.addEventListener("hashchange", hash);
    onCleanup(() => {
      window.removeEventListener("keydown", tecla);
      window.removeEventListener("hashchange", hash);
    });
  });

  const ItemLista = (m: Modelo) => (
    <li>
      <button classList={{ ativo: atual()?.id === m.id }} onClick={() => abrir(m.id)}>
        <Show when={favoritos().includes(m.id)}><span class="estrela">★</span></Show>
        {m.titulo}
      </button>
    </li>
  );

  return (
    <div class="app">
      <header class="topo">
        <button class="marca" onClick={inicio}>
          <img src={`${import.meta.env.BASE_URL}icone.svg`} alt="" width="28" height="28" />
          <span>Evolucionador</span>
        </button>
        <button class="busca" onClick={() => setPaleta(true)}>
          <span>Buscar modelo…</span>
          <kbd>⌘K</kbd>
        </button>
        <span class="privado" title="Tudo roda no seu navegador. Nada é enviado a servidor algum.">● 100% local</span>
      </header>

      <nav class="lateral">
        <Show when={regiao()}>
          <button class="filtro" onClick={() => setRegiao(null)}>
            {NOMES_REGIAO[regiao()!]} ✕
          </button>
        </Show>
        <Show when={favoritos().length}>
          <h2>Favoritos</h2>
          <ul>
            <For each={favoritos().map((id) => porId.get(id)).filter(Boolean) as Modelo[]}>{ItemLista}</For>
          </ul>
        </Show>
        <For each={porTipo()}>
          {([tipo, lista]) => (
            <>
              <h2>{NOMES_TIPO[tipo]}</h2>
              <ul>
                <For each={lista}>{ItemLista}</For>
              </ul>
            </>
          )}
        </For>
      </nav>

      <main class="conteudo">
        <Show
          when={atual()}
          keyed
          fallback={
            <section class="inicio">
              <div class="palco">
                <Suspense fallback={<div class="carregando">Carregando anatomia 3D…</div>}>
                  <Esqueleto3D ativas={regioesAtivas} selecionada={regiao()} selecionar={(r) => setRegiao((a) => (a === r ? null : r))} pairar={setPairando} />
                </Suspense>
                <div class="hud">
                  <div class="hud-regiao">{NOMES_REGIAO[pairando() ?? regiao() ?? ""] ?? "Gire, aproxime e clique numa região"}</div>
                </div>
              </div>
              <div class="painel-inicio">
                <h1>{regiao() ? NOMES_REGIAO[regiao()!] : "O que vamos escrever?"}</h1>
                <p class="sub">
                  Escolha o modelo, ajuste os poucos campos que mudam e copie. O exame físico vem preenchido em cenário normal; as descrições seguem a técnica do Campbell e do Rockwood.
                </p>
                <div class="cartoes">
                  <For each={filtrados().filter((m) => !regiao() || m.regiao === regiao())}>
                    {(m) => (
                      <button class={`cartao t-${m.tipo}`} onClick={() => abrir(m.id)}>
                        <span class="etiqueta">{NOMES_TIPO[m.tipo]}</span>
                        <strong>{m.titulo}</strong>
                        <span class="campos">{m.campos.length} campos</span>
                      </button>
                    )}
                  </For>
                </div>
                <p class="atalhos">
                  <kbd>⌘K</kbd> buscar · <kbd>⌘↵</kbd> copiar · <kbd>Esc</kbd> voltar
                </p>
              </div>
            </section>
          }
        >
          {(m) => <Editor modelo={m} avisar={avisar} />}
        </Show>
      </main>

      <Show when={paleta()}>
        <Paleta modelos={modelos} abrir={abrir} fechar={() => setPaleta(false)} />
      </Show>
      <Show when={aviso()}>
        <div class="aviso" role="status">{aviso()}</div>
      </Show>
    </div>
  );
}
