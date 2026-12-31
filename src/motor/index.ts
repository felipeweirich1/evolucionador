// Ponte com o motor em Rust/WebAssembly (crates/motor).
import { respondida } from "./condicao";
import iniciarWasm, { Buscador, renderizar as renderizarWasm } from "../../crates/motor/pkg/motor.js";
import type { Modelo, Segmento, Valores } from "../tipos";

let buscador: Buscador | null = null;

export async function iniciarMotor(modelos: Modelo[]): Promise<void> {
  await iniciarWasm();
  buscador = new Buscador(
    JSON.stringify(
      modelos.map((m) => ({
        id: m.id,
        titulo: m.titulo,
        chaves: [m.tipo, m.regiao, ...m.tags, ...m.campos.flatMap((c) => c.opcoes ?? [])].join(" "),
      })),
    ),
  );
}

export function renderizar(texto: string, valores: Valores): Segmento[] {
  return JSON.parse(renderizarWasm(texto, JSON.stringify(valores)));
}

export function buscar(consulta: string, limite = 30): { id: string; pontos: number }[] {
  return buscador ? JSON.parse(buscador.buscar(consulta, limite)) : [];
}

/** Texto final para colar no prontuário (campos pendentes viram ___). */
export function paraTexto(segs: Segmento[]): string {
  return segs.map((s) => ("t" in s ? s.t : "v" in s ? s.v : "___")).join("");
}

/** Avalia uma condição do #se sobre os valores. */
export const satisfaz = (cond: string, valores: Valores): boolean => paraTexto(renderizar(`{{#se ${cond}}}1{{/se}}`, valores)) === "1";

export function alertasAtivos(m: Modelo, valores: Valores): string[] {
  return m.alertas.filter((a) => respondida(a.se, valores) && satisfaz(a.se, valores)).map((a) => a.texto);
}
