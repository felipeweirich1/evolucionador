// Renderiza todos os modelos com os valores padrão, usando o motor WASM real.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { initSync, renderizar } from "../crates/motor/pkg/motor.js";
import { preferencias } from "../src/estado.ts";
import { carregarModelos } from "../ferramentas/modelos.ts";

initSync({ module: readFileSync(new URL("../crates/motor/pkg/motor_bg.wasm", import.meta.url)) });
const { modelos } = carregarModelos("conteudo");

function render(id: string, extra: Record<string, unknown> = {}) {
  const m = modelos.find((x) => x.id === id)!;
  const v = Object.fromEntries(m.campos.map((c) => [c.id, c.padrao ?? (c.tipo === "multi" ? [] : c.tipo === "sim_nao" ? false : "")]));
  const segs = JSON.parse(renderizar(m.texto, JSON.stringify({ ...v, ...extra })));
  return segs.map((s: any) => s.t ?? s.v ?? `[${s.p}]`).join("") as string;
}

for (const m of modelos) {
  test(`${m.id}: renderiza sem sobras de sintaxe`, () => {
    const t = render(m.id);
    assert.doesNotMatch(t, /\{\{|\}\}|undefined|\[object/);
    assert.doesNotMatch(t, / [,.;]|\.\.|  /);
    if (process.env.MOSTRAR) console.log(`\n##### ${m.id}\n${t}`);
  });
}

test("receita: só imprime o que foi escolhido", () => {
  const t = render("receita-pos-operatorio", { tev: "nenhuma", analgesicos: ["dipirona"] });
  assert.match(t, /Dipirona/);
  assert.doesNotMatch(t, /Enoxaparina|Tramadol|SUBCUT/);
});

test("ATQ cimentada não descreve press-fit", () => {
  assert.doesNotMatch(render("atq-posterolateral", { fixacao: "cimentada" }), /press-fit|não cimentad/);
});

test("entorse: Ottawa positiva não convive com exame negativo", () => {
  const t = render("entorse-tornozelo", { ottawa: ["dor no navicular"] });
  assert.match(t, /Ottawa positivas: dor no navicular[\s\S]*Solicitadas radiografias/);
  assert.doesNotMatch(t, /Sem dor à palpação da borda|não indicadas/);
});

test("medidas intraoperatórias nunca vêm inventadas", () => {
  for (const id of ["dhs-transtrocanteriana", "haste-cefalomedular"]) assert.match(render(id), /\[tad\].*[\s\S]*\[sangramento\]/);
});

test("receita: profilaxia de TEV é decisão explícita", () => assert.match(render("receita-pos-operatorio"), /\[tev\]/));

test("preferências salvas nunca incluem dados do paciente", () => {
  for (const m of modelos) {
    const p = preferencias(m, Object.fromEntries(m.campos.map((c) => [c.id, "x"])));
    for (const id of ["lado", "idade", "diagnostico", "classificacao", "tad", "sangramento", "intercorrencias", "queixas"]) assert.ok(!(id in p), `${m.id}: ${id}`);
    if (m.tipo !== "cirurgia") assert.deepEqual(p, {});
  }
});
