// Fichas enxutas -> modelos completos. Ficha de cirurgia (conteudo/cirurgias) e de fratura (conteudo/fraturas).
import type { Campo, Conduta, Guia, Modelo, TipoCampo } from "../src/tipos";

const TIPO: Record<string, TipoCampo> = { e: "escolha", m: "multi", t: "texto", a: "area", n: "numero", s: "sim_nao" };

/** "id | Rótulo | tipo | opções;separadas | padrão | unidade | grupo" (tipo: e m t a n s; com "?" o vazio é aceito) */
export function campo(linha: string, grupoPadrao: string): Campo {
  const [id, rotulo, t, ops, padrao, unidade, grupo] = linha.split("|").map((x) => x.trim());
  const tipo = TIPO[t?.replace("?", "")];
  if (!tipo) throw new Error(`campo com tipo inválido: ${linha}`);
  const lista = ops ? ops.split(";").map((x) => x.trim()) : [];
  const c: Campo = { id, rotulo, tipo, grupo: grupo || grupoPadrao };
  if (tipo === "escolha" || tipo === "multi") c.opcoes = lista;
  else if (lista.length) c.sugestoes = tipo === "numero" ? lista.map(Number) : lista;
  if (unidade) c.unidade = unidade;
  if (t.endsWith("?")) c.opcional = true;
  if (padrao) c.padrao = tipo === "sim_nao" ? padrao === "sim" : tipo === "numero" ? Number(padrao) : padrao;
  return c;
}

/** "R52" -> Rockwood cap. 52; "C59.9" -> Campbell, Técnica 59.9; "C38" -> Campbell cap. 38. Outros textos passam direto. */
export function referencia(r: string): string {
  const m = /^([RC])(\d+)(\.\d+)?$/.exec(String(r));
  if (!m) return String(r);
  const livro = m[1] === "R" ? "Rockwood and Green's Fractures in Adults, 10ª ed. (2025)" : "Campbell's Operative Orthopaedics, 15ª ed. (2026)";
  return `${livro}, cap. ${m[2]}${m[3] ? ` – Técnica ${m[2]}${m[3]}` : ""}`;
}

const NV: Record<string, string> = {
  ms: "Pulsos radial e ulnar presentes, perfusão menor que 2 segundos, motricidade e sensibilidade dos nervos axilar, radial, mediano e ulnar preservadas.",
  mao: "Perfusão digital menor que 2 segundos, sensibilidade preservada nas polpas digitais, flexores e extensores ativos.",
  mi: "Pulsos pedioso e tibial posterior presentes, perfusão menor que 2 segundos, dorsiflexão, flexão plantar e sensibilidade do pé preservadas. Compartimentos livres.",
  coluna: "Força grau V nos quatro membros, sensibilidade e reflexos preservados, sem sinais de liberação piramidal. Sensibilidade perianal e tônus esfincteriano preservados.",
  torax: "Pulsos periféricos presentes, perfusão menor que 2 segundos, sem déficit nos membros superiores.",
};

const lados = (g: unknown): Campo[] =>
  g ? [{ id: "lado", rotulo: "Lado", tipo: "escolha", opcoes: g === "f" ? ["direita", "esquerda"] : ["direito", "esquerdo"], grupo: "Geral" }] : [];

const ANESTESIA: Record<string, string[]> = {
  raqui: ["raquianestesia", "raquianestesia + bloqueio periférico", "anestesia geral"],
  plexo: ["bloqueio de plexo braquial + sedação", "anestesia geral + bloqueio de plexo", "anestesia geral"],
  geral: ["anestesia geral", "anestesia geral + bloqueio periférico"],
  local: ["anestesia local", "anestesia local + sedação", "bloqueio de plexo braquial + sedação"],
};

export interface FichaCirurgia {
  id: string; titulo: string; regiao: string; tags?: string[]; diagnostico: string; procedimento: string;
  lado?: "m" | "f"; anestesia: keyof typeof ANESTESIA; posicao: string; garrote?: boolean; antibiotico?: string;
  campos?: string[]; passos: string; fechamento?: string; pos: string; alertas?: { se: string; texto: string }[]; refs: string[];
}

/** "{{n}} parafuso(s) distal(is)" vira singular ou plural conforme o valor de n. */
export const plural = (t: string) =>
  t.replace(/\{\{(\w+)\}\} ((?:[\wÀ-ú]+\((?:s|is)\) ?)+)/g, (_, n, palavras) => {
    const fim = palavras.endsWith(" ") ? " " : "";
    const p = palavras.trim();
    const um = p.replace(/\((s|is)\)/g, "");
    const varios = p.replace(/l\(is\)/g, "is").replace(/\(s\)/g, "s");
    return `{{${n}}} {{#se ${n} = 1}}${um}{{senao}}${varios}{{/se}}${fim}`;
  });

/** Passo inteiro dentro de um único {{#se}}: a quebra de linha entra no bloco, para não sobrar linha vazia. */
export const juntar = (t: string) =>
  t.split("\n").reduce((ac, l) => {
    let n = 0, blocos = 0, senao = false;
    for (const m of l.matchAll(/\{\{(#se|senao|\/se)/g)) {
      if (m[1] === "#se" && n++ === 0) blocos++;
      if (m[1] === "senao" && n === 1) senao = true;
      if (m[1] === "/se") n--;
    }
    const inteiro = blocos === 1 && !senao && l.startsWith("{{#se") && l.endsWith("{{/se}}");
    return ac + (inteiro ? l.replace(/^(\{\{#se[^}]*\}\})/, "$1\n") : "\n" + l);
  }, "");

export function expandirCirurgia(f: FichaCirurgia): Partial<Modelo> {
  const lado = f.lado ? " {{lado}}" : "";
  const composto = f.diagnostico.includes("{{"); // cita outros campos: vai direto no texto
  const atb: Campo = { id: "antibiotico", rotulo: "Antibiótico", tipo: "texto", grupo: "Geral", padrao: f.antibiotico ?? "cefazolina 2 g EV na indução", sugestoes: f.antibiotico ? [f.antibiotico] : ["cefazolina 2 g EV na indução", "cefazolina 3 g EV na indução", "clindamicina 900 mg EV na indução"] };
  return {
    id: f.id, tipo: "cirurgia", titulo: f.titulo, regiao: f.regiao, tags: f.tags ?? [],
    campos: [
      ...lados(f.lado),
      ...(composto ? [] : [{ id: "diagnostico", rotulo: "Diagnóstico", tipo: "texto", padrao: f.diagnostico, grupo: "Geral" } as Campo]),
      { id: "anestesia", rotulo: "Anestesia", tipo: "escolha", opcoes: ANESTESIA[f.anestesia], padrao: ANESTESIA[f.anestesia][0], grupo: "Geral" },
      atb,
      ...(f.garrote ? [{ id: "garrote", rotulo: "Garrote", tipo: "sim_nao", padrao: true, grupo: "Geral" } as Campo] : []),
      ...(f.campos ?? []).map((l) => campo(l, "Implantes e técnica")),
      { id: "sangramento", rotulo: "Sangramento estimado", tipo: "numero", unidade: "mL", sugestoes: [50, 100, 200, 300, 500], grupo: "Final", opcional: f.garrote || undefined },
      { id: "intercorrencias", rotulo: "Intercorrências", tipo: "texto", padrao: "Sem intercorrências", grupo: "Final" },
      { id: "pos", rotulo: "Pós-operatório", tipo: "area", padrao: f.pos, grupo: "Final" },
    ],
    alertas: f.alertas ?? [],
    texto: `DESCRIÇÃO CIRÚRGICA
Diagnóstico: ${composto ? f.diagnostico : "{{diagnostico}}"}${lado}
Cirurgia: ${f.procedimento}${lado}

Paciente ${f.posicao}, sob {{anestesia}}. {{#se antibiotico}}Antibiótico: {{antibiotico}}.{{/se}}{{#se garrote}} Garrote pneumático.{{/se}}
Assepsia, antissepsia e campos estéreis.${juntar(plural(f.passos.trim()))}
${f.fechamento ?? "Lavagem com SF 0,9%, revisão da hemostasia, fechamento por planos e curativo."}

{{intercorrencias}}. ${f.garrote ? "{{#se sangramento}}Sangramento estimado de {{sangramento}} mL.{{/se}}" : "Sangramento estimado de {{sangramento}} mL."}
Pós-op: {{pos}}.`.replace(f.garrote ? /$^/ : /\{\{#se garrote\}\}.*?\{\{\/se\}\}/, ""),
    referencias: f.refs.map(referencia),
  };
}

export interface FichaFratura {
  id: string; titulo: string; regiao: string; tags?: string[]; hd: string; lado?: "m" | "f"; mecanismo: string[];
  dor: string; exame: string; exame_extra?: string; nv: string; rx: string; dados?: string[]; achados?: string; fechada?: boolean;
  sistemas: { nome: string; uso?: string; graus: string[] }[];
  conservador: string[]; cirurgico: string[]; plano_conservador: string; plano_cirurgico: string; retorno?: string;
  porque: string; cuidados?: string[]; cirurgias?: string[]; alertas?: { se: string; texto: string }[]; refs: string[];
}

const COND: Record<string, Conduta> = { C: "conservador", X: "cirúrgico", I: "individualizar", "-": "descritivo" };

export function expandirFratura(f: FichaFratura): Partial<Modelo> {
  const guia: Guia = {
    sistemas: f.sistemas.map((s) => ({
      nome: s.nome,
      uso: s.uso,
      graus: s.graus.map((l) => {
        const [g, descricao, c, porque] = l.split("|").map((x) => x.trim());
        if (!COND[c]) throw new Error(`${f.id}: grau com conduta inválida: ${l}`);
        return { grau: g, descricao, conduta: COND[c], porque };
      }),
    })),
    conservador: f.conservador, cirurgico: f.cirurgico, porque: f.porque, cuidados: f.cuidados ?? [], cirurgias: f.cirurgias ?? [],
  };
  const lado = f.lado ? " {{lado}}" : "";
  const temPele = !f.fechada;
  const E = "Exame físico", R = "Radiografia e classificação", C = "Conduta";
  return {
    id: f.id, tipo: "pronto-socorro", titulo: f.titulo, regiao: f.regiao, tags: [...(f.tags ?? []), "fratura", "trauma", ...f.sistemas.map((s) => s.nome)],
    guia,
    campos: [
      ...lados(f.lado),
      { id: "idade", rotulo: "Idade", tipo: "numero", unidade: "anos", grupo: "Geral" },
      { id: "mecanismo", rotulo: "Mecanismo", tipo: "texto", sugestoes: f.mecanismo, grupo: "Geral" },
      { id: "tempo", rotulo: "Tempo de trauma", tipo: "texto", sugestoes: ["2 horas", "6 horas", "1 dia", "3 dias"], grupo: "Geral" },
      { id: "comorbidades", rotulo: "Comorbidades, medicações e alergias", tipo: "texto", sugestoes: ["nega"], grupo: "Geral" },
      { id: "exame", rotulo: "Exame local", tipo: "area", padrao: f.exame, grupo: E },
      ...(temPele ? ([
        { id: "exposta", rotulo: "Fratura exposta", tipo: "sim_nao", padrao: false, grupo: E },
        { id: "gustilo", rotulo: "Gustilo-Anderson", tipo: "escolha", opcoes: ["I", "II", "IIIA", "IIIB", "IIIC"], grupo: E, mostrar: "exposta" },
      ] as Campo[]) : []),
      { id: "deficit", rotulo: "Alteração neurovascular", tipo: "texto", dica: "vazio = exame normal", opcional: true, grupo: E },
      { id: "classificacao", rotulo: "Classificação", tipo: "texto", dica: "toque num grau do índice abaixo", grupo: R },
      ...(f.dados ?? []).map((l) => campo(l, R)),
      { id: "tc", rotulo: "Tomografia", tipo: "texto", dica: "vazio = não realizada", opcional: true, grupo: R },
      { id: "conduta", rotulo: "Conduta", tipo: "escolha", opcoes: ["conservador", "cirúrgico"], grupo: C },
      { id: "plano_conservador", rotulo: "Plano conservador", tipo: "area", padrao: f.plano_conservador, grupo: C, mostrar: "conduta = conservador" },
      { id: "retorno", rotulo: "Retorno", tipo: "texto", padrao: f.retorno ?? "7 dias com novo RX", grupo: C, mostrar: "conduta = conservador" },
      { id: "plano_cirurgico", rotulo: "Plano cirúrgico", tipo: "area", padrao: f.plano_cirurgico, grupo: C, mostrar: "conduta = cirúrgico" },
    ],
    alertas: [
      ...(temPele ? [
        { se: "exposta", texto: "Fratura exposta: antibiótico EV o quanto antes, de preferência na 1ª hora, e desbridamento cirúrgico (Rockwood 10ª, cap. 16)." },
      ] : []),
      { se: "deficit", texto: "Alteração neurovascular: documente antes e depois de reduzir ou imobilizar e reavalie a urgência." },
      ...(f.alertas ?? []),
    ],
    texto: `ATENDIMENTO ORTOPÉDICO – PRONTO-SOCORRO
Paciente{{#se idade}} de {{idade}} anos{{/se}}, {{mecanismo}} há {{tempo}}, com dor ${f.dor}${lado}. Nega TCE, perda de consciência ou outras queixas. Comorbidades/medicações/alergias: {{comorbidades}}.

Ao exame: bom estado geral, lúcido e orientado. {{exame}} ${f.exame_extra ? f.exame_extra + " " : ""}${temPele ? "{{#se exposta}}Fratura exposta, Gustilo {{gustilo}}.{{senao}}Pele íntegra.{{/se}} " : ""}{{#se deficit}}Alteração neurovascular: {{deficit}}.{{senao}}${NV[f.nv] ?? f.nv}{{/se}}

RX (${f.rx}): ${f.hd}${lado}.${f.achados ? " " + f.achados.trim() : ""}
Classificação: {{classificacao}}.{{#se tc}}
TC: {{tc}}.{{/se}}

HD: ${f.hd}${lado}${temPele ? "{{#se exposta}}, exposta (Gustilo {{gustilo}}){{/se}}" : ""}.
CD: {{#se nao conduta}}{{conduta}}{{/se}}{{#se conduta = conservador}}tratamento conservador. {{plano_conservador}} Analgesia. Oriento sinais de alerta (dor progressiva, dormência, palidez, extremidade fria) e retorno imediato se ocorrerem. Reavaliação em {{retorno}}.{{/se}}{{#se conduta = cirúrgico}}tratamento cirúrgico. ${temPele ? "{{#se exposta}}Antibiótico EV imediato, profilaxia antitetânica conforme vacinação, curativo estéril e desbridamento em centro cirúrgico. {{/se}}" : ""}{{plano_cirurgico}} Analgesia, jejum, exames pré-operatórios e internação.{{/se}}`,
    referencias: f.refs.map(referencia),
  };
}
