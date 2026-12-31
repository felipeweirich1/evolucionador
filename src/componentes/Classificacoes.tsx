import { For, Show, createMemo, createSignal } from "solid-js";
import { Criterios, TabelaGraus } from "./Guia";
import { NOMES_REGIAO, type Modelo } from "../tipos";

const simples = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Todas as classificações dos modelos de pronto-socorro, por região. */
export default function Classificacoes(p: { modelos: Modelo[] }) {
  const [filtro, setFiltro] = createSignal("");
  const comGuia = p.modelos.filter((m) => m.guia).map((m) => ({ m, chave: simples([m.titulo, NOMES_REGIAO[m.regiao], ...m.tags].join(" ")) }));
  const total = comGuia.reduce((n, { m }) => n + m.guia!.sistemas.length, 0);
  const grupos = createMemo(() => {
    const termos = simples(filtro()).split(/\s+/).filter(Boolean);
    const achados = comGuia.filter(({ chave }) => termos.every((t) => chave.includes(t))).map(({ m }) => m);
    return Object.keys(NOMES_REGIAO)
      .map((r) => [r, achados.filter((m) => m.regiao === r)] as const)
      .filter(([, l]) => l.length);
  });

  return (
    <section class="indice">
      <h1>Índice de classificações</h1>
      <p class="sub">
        {total} classificações em {comGuia.length} lesões. Abra uma lesão para ver os graus, o tratamento sugerido e o motivo.
      </p>
      <input type="search" aria-label="Filtrar classificações" placeholder="Schatzker, tornozelo, escafoide…" value={filtro()} onInput={(e) => setFiltro(e.currentTarget.value)} />
      <Show when={!grupos().length}>
        <p class="sub">Nenhuma classificação encontrada para “{filtro()}”.</p>
      </Show>
      <For each={grupos()}>
        {([r, lista]) => (
          <>
            <h2>{NOMES_REGIAO[r]}</h2>
            <For each={lista}>
              {(m) => {
                const [aberto, setAberto] = createSignal(false);
                return (
                  <details class="lesao" onToggle={(e) => e.target === e.currentTarget && setAberto(e.currentTarget.open)}>
                    <summary>
                      <strong>{m.titulo}</strong>
                      <span>{m.guia!.sistemas.map((s) => s.nome).join(" · ")}</span>
                    </summary>
                    <Show when={aberto()}>
                      <For each={m.guia!.sistemas}>
                        {(s) => (
                          <>
                            <h3>{s.nome}</h3>
                            <TabelaGraus sistema={s} />
                          </>
                        )}
                      </For>
                      <h3>Conservador ou cirúrgico</h3>
                      <Criterios guia={m.guia!} />
                      <p class="uso">{m.referencias.join(" · ")}</p>
                      <a class="abrir" href={`#${m.id}`}>
                        Abrir evolução de pronto-socorro
                      </a>
                    </Show>
                  </details>
                );
              }}
            </For>
          </>
        )}
      </For>
    </section>
  );
}
