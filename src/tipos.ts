export type TipoModelo = "cirurgia" | "evolucao" | "pronto-socorro" | "ambulatorio" | "receita";
export type TipoCampo = "escolha" | "multi" | "texto" | "area" | "numero" | "sim_nao";

export type Valor = string | number | boolean | string[];
export type Valores = Record<string, Valor>;

export interface Campo {
  id: string;
  rotulo: string;
  tipo: TipoCampo;
  opcoes?: string[];
  sugestoes?: (string | number)[];
  padrao?: Valor;
  unidade?: string;
  dica?: string;
  grupo?: string;
}

export interface Alerta {
  se: string;
  texto: string;
}

export interface Modelo {
  id: string;
  tipo: TipoModelo;
  titulo: string;
  regiao: string;
  tags: string[];
  campos: Campo[];
  alertas: Alerta[];
  texto: string;
  referencias: string[];
}

export type Segmento = { t: string } | { c: string; v: string } | { p: string };

export const NOMES_TIPO: Record<TipoModelo, string> = {
  cirurgia: "Descrições cirúrgicas",
  evolucao: "Evoluções",
  "pronto-socorro": "Pronto-socorro",
  ambulatorio: "Ambulatório",
  receita: "Receitas",
};

export const NOMES_REGIAO: Record<string, string> = {
  geral: "Geral",
  "coluna-cervical": "Coluna cervical",
  coluna: "Coluna toracolombar",
  ombro: "Ombro",
  umero: "Úmero",
  cotovelo: "Cotovelo",
  antebraco: "Antebraço",
  punho: "Punho",
  mao: "Mão",
  pelve: "Pelve e acetábulo",
  quadril: "Quadril",
  femur: "Fêmur",
  joelho: "Joelho",
  tibia: "Tíbia",
  tornozelo: "Tornozelo",
  pe: "Pé",
};
