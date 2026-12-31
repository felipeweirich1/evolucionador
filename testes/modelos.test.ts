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

const guias = modelos.filter((m) => m.guia);

test("guias: classificação e conduta são sempre decisão do médico", () => {
  assert.ok(guias.length >= 60);
  for (const m of guias) assert.match(render(m.id), /\[classificacao\][\s\S]*CD: \[conduta\]/, m.id);
});

for (const m of guias) {
  test(`${m.id}: as duas condutas e os casos alterados saem limpos`, () => {
    for (const conduta of ["conservador", "cirúrgico"])
      for (const extra of [{}, { exposta: true, gustilo: "II", deficit: "hipoestesia", tc: "sem novos traços" }]) {
        const t = render(m.id, { conduta, ...extra });
        assert.doesNotMatch(t, /\{\{|\}\}|undefined| [,.;]|\.\.|  /);
        assert.match(t, conduta === "cirúrgico" ? /CD: tratamento cirúrgico/ : /CD: tratamento conservador/);
      }
    for (const s of m.guia!.sistemas) assert.ok(s.graus.length, s.nome);
  });
}

test("cirurgias: toda escolha possível sai limpa", () => {
  for (const m of modelos.filter((x) => x.tipo === "cirurgia"))
    for (const c of m.campos) {
      const vals = c.tipo === "escolha" ? c.opcoes! : c.tipo === "sim_nao" ? [true, false] : c.tipo === "numero" ? c.sugestoes ?? [] : [];
      for (const v of vals) {
        const t = render(m.id, { [c.id]: v });
        assert.doesNotMatch(t, /\{\{|\}\}|undefined| [,.;]|\.\.|  |\((s|a|is)\)/, `${m.id}: ${c.id}=${v}`);
        assert.equal(t.split("\n\n").length, 3, `${m.id}: ${c.id}=${v} deixou linha vazia`);
        assert.doesNotMatch(t, /lado direita|\b1 (parafusos|fios|pinos)\b/, `${m.id}: ${c.id}=${v}`);
      }
    }
});

test("achados de um caso não viram preferência para o próximo", () => {
  const m = modelos.find((x) => x.id === "placa-diafise-umero")!;
  const p = preferencias(m, Object.fromEntries(m.campos.map((c) => [c.id, "x"])));
  assert.ok(!("radial" in p) && "via" in p);
});

test("cirurgias: escolha que muda o texto nunca some sem o médico notar", () => {
  const ruins: string[] = [];
  for (const m of modelos.filter((x) => x.tipo === "cirurgia"))
    for (const c of m.campos.filter((x) => x.tipo === "escolha" && !x.padrao)) if (!render(m.id).includes(`[${c.id}]`)) ruins.push(`${m.id}: ${c.id}`);
  assert.deepEqual(ruins, []);
});

test("cirurgias: o lado vem logo depois de uma região do corpo", () => {
  const ruins: string[] = [];
  const reg = /(mão|clavícula|escápula|tíbia|coxa|perna|patela|fíbula|sacroilíaca|esternoclavicular|acromioclavicular|ombro|úmero|cotovelo|antebraço|punho|escafoide|quadril|fêmur|joelho|tornozelo|calcâneo|tálus|pé|membro inferior|hemitórax|olécrano|acetábulo|rádio|Aquiles|lado)( proximal| distal| posterior)? (direit|esquerd)[ao]$/;
  for (const m of modelos.filter((x) => x.tipo === "cirurgia" && x.campos.some((c) => c.id === "lado"))) {
    const lado = m.campos.find((c) => c.id === "lado")!.opcoes![0];
    for (const l of render(m.id, { lado }).split("\n").slice(1, 3)) if (!reg.test(l)) ruins.push(`${m.id}: ${l}`);
  }
  assert.deepEqual(ruins, []);
});
