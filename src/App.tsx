import { For, Show, Suspense, createMemo, createSignal, lazy, onCleanup, onMount } from "solid-js";
import modelos from "virtual:modelos";
import Editor from "./componentes/Editor";
import Classificacoes from "./componentes/Classificacoes";
import Paleta from "./componentes/Paleta";
import { favoritos, marcarRecente, recentes } from "./estado";
import { NOMES_REGIAO, NOMES_TIPO, type Modelo, type TipoModelo } from "./tipos";

const Esqueleto3D = lazy(() => import("./anatomia/Esqueleto3D"));

const ORDEM: TipoModelo[] = ["cirurgia", "evolucao", "pronto-socorro", "ambulatorio", "receita"];

const INDICE = "#classificacoes";

export default function App() {
  const porId = new Map(modelos.map((m) => [m.id, m]));
  const [atual, setAtual] = createSignal<Modelo | null>(porId.get(location.hash.slice(1)) ?? null);
  const [indice, setIndice] = createSignal(location.hash === INDICE);
  const [paleta, setPaleta] = createSignal(false);
  const [regiao, setRegiao] = createSignal<string | null>(null);
  const [pairando, setPairando] = createSignal<string | null>(null);
  const [aviso, setAviso] = createSignal<string | null>(null);

  const regioesAtivas = new Set(modelos.map((m) => m.regiao));
  const filtrados = createMemo(() => (regiao() ? modelos.filter((m) => m.regiao === regiao() || m.regiao === "geral") : modelos));
  const porRegiao = (l: Modelo[]) => Object.keys(NOMES_REGIAO).map((r) => [r, l.filter((m) => m.regiao === r)] as const).filter(([, x]) => x.length);
  // Sem região escolhida, a página inicial mostra só os mais usados: a lista completa fica na lateral.
  const cartoes = createMemo(() => {
    if (regiao()) return modelos.filter((m) => m.regiao === regiao());
    const usados = [...new Set([...favoritos(), ...recentes()])].map((id) => porId.get(id)).filter(Boolean) as Modelo[];
    return (usados.length ? usados : modelos.filter((m) => m.regiao === "geral")).slice(0, 8);
  });
  const porTipo = createMemo(() => ORDEM.map((t) => [t, filtrados().filter((m) => m.tipo === t)] as const).filter(([, l]) => l.length));

  const abrir = (id: string) => {
    const m = porId.get(id);
    if (!m) return;
    setAtual(m);
    setIndice(false);
    setPaleta(false);
    marcarRecente(id);
    history.replaceState(null, "", "#" + id);
    document.querySelector(".conteudo")?.scrollTo({ top: 0 });
  };
  const abrirIndice = () => {
    setAtual(null);
    setIndice(true);
    history.replaceState(null, "", INDICE);
    document.querySelector(".conteudo")?.scrollTo({ top: 0 });
  };
  const inicio = () => {
    setAtual(null);
    setIndice(false);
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
      else if (e.key === "Escape" && !paleta() && (atual() || indice())) inicio();
    };
    const hash = () => (location.hash === INDICE ? abrirIndice() : location.hash.length > 1 ? abrir(location.hash.slice(1)) : inicio());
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
        <button class="ir-indice" classList={{ ativo: indice() }} onClick={abrirIndice}>Índice de classificações</button>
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
            <details class="secao" open={!!regiao() || atual()?.tipo === tipo || lista.length < 6}>
              <summary>
                {NOMES_TIPO[tipo]} <span>{lista.length}</span>
              </summary>
              <For each={porRegiao(lista)}>
                {([r, itens]) => (
                  <>
                    <h3>{NOMES_REGIAO[r]}</h3>
                    <ul>
                      <For each={itens}>{ItemLista}</For>
                    </ul>
                  </>
                )}
              </For>
            </details>
          )}
        </For>
      </nav>

      <main class="conteudo">
        <Show
          when={atual()}
          keyed
          fallback={
            <Show when={!indice()} fallback={<Classificacoes modelos={modelos} />}>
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
                  <Show when={!regiao()}>
                    <button class="cartao" onClick={abrirIndice}>
                      <span class="etiqueta">Consulta rápida</span>
                      <strong>Índice de classificações ortopédicas</strong>
                      <span class="campos">graus, tratamento sugerido e critérios</span>
                    </button>
                  </Show>
                  <For each={cartoes()}>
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
            </Show>
          }
        >
          {(m) => <Editor modelo={m} titulo={(id) => porId.get(id)?.titulo ?? id} avisar={avisar} />}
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
