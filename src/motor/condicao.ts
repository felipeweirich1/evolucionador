import type { Valores } from "../tipos.ts";

/** Comparação ("talus != centrado") sobre campo vazio ainda não é resposta: não deve gerar alerta. */
export function respondida(cond: string, valores: Valores): boolean {
  const m = /^(\w+)\s*(?:!=|<=|>=|=|<|>)/.exec(cond.trim());
  const v = m && valores[m[1]];
  return !m || (v !== "" && v !== undefined && v !== null);
}
