// Nenhum alerta pode aparecer antes de o médico preencher o dado que o justifica.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { initSync, renderizar } from "../crates/motor/pkg/motor.js";
import { respondida } from "../src/motor/condicao.ts";
import { carregarModelos } from "../ferramentas/modelos.ts";

initSync({ module: readFileSync(new URL("../crates/motor/pkg/motor_bg.wasm", import.meta.url)) });
const PERMITIDOS = new Set([
  "microdiscectomia", // pede para confirmar lado e nível enquanto o lado está vazio
  "placa-diafise-umero", "receita-pos-operatorio", // lembretes sobre a opção que já vem marcada
]);

test("alertas não disparam com o modelo em branco", () => {
  const ruins: string[] = [];
  for (const m of carregarModelos("conteudo").modelos) {
    const v = Object.fromEntries(m.campos.map((c) => [c.id, c.padrao ?? (c.tipo === "multi" ? [] : c.tipo === "sim_nao" ? false : "")]));
    for (const a of m.alertas ?? []) {
      const s = JSON.parse(renderizar(`{{#se ${a.se}}}X{{/se}}`, JSON.stringify(v)));
      if (s.length && respondida(a.se, v) && !PERMITIDOS.has(m.id)) ruins.push(`${m.id}: ${a.se} -> ${a.texto}`);
    }
  }
  assert.deepEqual(ruins, []);
});
