// Lê e valida os modelos YAML de conteudo/. Usado pelo Vite (build) e pelos testes.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { load } from "js-yaml";
import { NOMES_REGIAO, type Modelo, type TipoCampo, type TipoModelo } from "../src/tipos";

const TIPOS: TipoModelo[] = ["cirurgia", "evolucao", "pronto-socorro", "ambulatorio", "receita"];
const CAMPOS: TipoCampo[] = ["escolha", "multi", "texto", "area", "numero", "sim_nao"];

function listar(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? listar(p) : n.endsWith(".yaml") ? [p] : [];
  });
}

/** Nomes de campo citados no texto: {{campo}} e {{#se campo ...}}. */
export function camposCitados(texto: string): string[] {
  const nomes = new Set<string>();
  for (const m of texto.matchAll(/\{\{\s*([^}]+?)\s*\}\}/g)) {
    let tag = m[1];
    if (tag === "senao" || tag === "/se") continue;
    if (tag.startsWith("#se ")) tag = tag.slice(4).replace(/^nao\s+/, "").split(/!=|>=|<=|=|>|</)[0];
    nomes.add(tag.trim());
  }
  return [...nomes];
}

export function validar(m: Modelo, arquivo: string): string[] {
  const erros: string[] = [];
  const e = (msg: string) => erros.push(`${arquivo}: ${msg}`);
  if (!m.id || !/^[a-z0-9-]+$/.test(m.id)) e("id ausente ou inválido (use minúsculas e hífens)");
  if (!m.titulo) e("titulo ausente");
  if (!TIPOS.includes(m.tipo)) e(`tipo "${m.tipo}" inválido (${TIPOS.join(", ")})`);
  if (!(m.regiao in NOMES_REGIAO)) e(`regiao "${m.regiao}" inválida (${Object.keys(NOMES_REGIAO).join(", ")})`);
  if (!m.texto) e("texto ausente");
  const ids = new Set<string>();
  for (const c of m.campos) {
    if (ids.has(c.id)) e(`campo duplicado: ${c.id}`);
    ids.add(c.id);
    if (!CAMPOS.includes(c.tipo)) e(`campo ${c.id}: tipo "${c.tipo}" inválido`);
    if ((c.tipo === "escolha" || c.tipo === "multi") && !c.opcoes?.length) e(`campo ${c.id}: escolha sem opcoes`);
    if (c.tipo === "escolha" && c.padrao !== undefined && !c.opcoes?.includes(String(c.padrao)))
      e(`campo ${c.id}: padrão "${c.padrao}" não está nas opções`);
  }
  for (const nome of camposCitados(m.texto)) if (!ids.has(nome)) e(`texto cita campo inexistente: {{${nome}}}`);
  for (const a of m.alertas) for (const nome of camposCitados(`{{#se ${a.se}}}`)) if (!ids.has(nome)) e(`alerta cita campo inexistente: ${nome}`);
  return erros;
}

export function carregarModelos(dir: string): { modelos: Modelo[]; arquivos: string[] } {
  const arquivos = listar(dir).sort();
  const erros: string[] = [];
  const modelos = arquivos.map((arq) => {
    const bruto = load(readFileSync(arq, "utf8")) as Partial<Modelo>;
    const m: Modelo = {
      id: String(bruto.id ?? ""),
      tipo: bruto.tipo as TipoModelo,
      titulo: String(bruto.titulo ?? ""),
      regiao: String(bruto.regiao ?? "geral"),
      tags: (bruto.tags ?? []).map(String),
      campos: (bruto.campos ?? []).map((c) => ({ ...c, rotulo: c.rotulo ?? c.id })),
      alertas: bruto.alertas ?? [],
      texto: String(bruto.texto ?? "").trimEnd(),
      referencias: (bruto.referencias ?? []).map(String),
    };
    erros.push(...validar(m, arq));
    return m;
  });
  const vistos = new Set<string>();
  for (const m of modelos) {
    if (vistos.has(m.id)) erros.push(`id repetido: ${m.id}`);
    vistos.add(m.id);
  }
  if (erros.length) throw new Error("Modelos inválidos:\n  " + erros.join("\n  "));
  return { modelos, arquivos };
}
