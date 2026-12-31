// Estado persistido só no navegador (localStorage). Nada de dado de paciente é salvo:
// apenas favoritos, recentes e preferências técnicas das cirurgias.
import { createSignal } from "solid-js";
import type { Modelo, Valores } from "./tipos";

const ler = <T,>(chave: string, padrao: T): T => {
  try {
    const v = localStorage.getItem("evo:" + chave);
    return v ? (JSON.parse(v) as T) : padrao;
  } catch {
    return padrao;
  }
};
const gravar = (chave: string, v: unknown) => localStorage.setItem("evo:" + chave, JSON.stringify(v));

const [favoritos, setFavoritos] = createSignal<string[]>(ler("favoritos", []));
const [recentes, setRecentes] = createSignal<string[]>(ler("recentes", []));
export { favoritos, recentes };

export function alternarFavorito(id: string) {
  const f = favoritos().includes(id) ? favoritos().filter((x) => x !== id) : [...favoritos(), id];
  setFavoritos(f);
  gravar("favoritos", f);
}

export function marcarRecente(id: string) {
  const r = [id, ...recentes().filter((x) => x !== id)].slice(0, 12);
  setRecentes(r);
  gravar("recentes", r);
}

export function valoresPadrao(m: Modelo): Valores {
  const v: Valores = {};
  for (const c of m.campos) {
    if (c.padrao !== undefined) v[c.id] = Array.isArray(c.padrao) ? [...c.padrao] : c.padrao;
    else if (c.tipo === "multi") v[c.id] = [];
    else if (c.tipo === "sim_nao") v[c.id] = false;
    else v[c.id] = "";
  }
  return v;
}

export const ultimosValores = (id: string): Valores | null => ler(`valores:${id}`, null);

/**
 * Só preferências do cirurgião (implante, técnica, anestesia). Ficam de fora lado, diagnóstico,
 * medidas, intercorrências e todo texto de evolução: são do paciente, e reaproveitá-los
 * arriscaria lateralidade errada no próximo caso.
 */
export function preferencias(m: Modelo, v: Valores): Valores {
  if (m.tipo !== "cirurgia") return {};
  const doPaciente = ["lado", "diagnostico", "classificacao"];
  return Object.fromEntries(
    m.campos.filter((c) => c.padrao !== undefined && c.grupo !== "Final" && c.grupo !== "Achados do caso" && !doPaciente.includes(c.id)).map((c) => [c.id, v[c.id]]),
  );
}

export function guardarValores(m: Modelo, v: Valores) {
  if (m.tipo === "cirurgia") gravar(`valores:${m.id}`, preferencias(m, v));
}
