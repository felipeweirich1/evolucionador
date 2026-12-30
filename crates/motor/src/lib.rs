//! Motor do Evolucionador.
//!
//! Duas peças, ambas expostas ao navegador via WebAssembly:
//! - `renderizar`: transforma o texto-base de um modelo + os valores dos campos
//!   em segmentos (texto fixo / valor preenchido / campo pendente);
//! - `Buscador`: busca aproximada (tolerante a acento, prefixo e erro de digitação)
//!   sobre todos os modelos.
//!
//! Sintaxe do texto-base:
//!   {{campo}}                         valor do campo
//!   {{#se campo}} ... {{/se}}         bloco se o campo estiver preenchido / marcado
//!   {{#se campo = valor}} ... {{senao}} ... {{/se}}
//!   {{#se campo != valor}}  {{#se campo > 25}}  {{#se campo < 3}}  {{#se nao campo}}

use serde::Serialize;
use serde_json::{Map, Value};
use wasm_bindgen::prelude::*;

// ---------------------------------------------------------------- renderização

const INI: char = '\u{E000}'; // início de valor: INI campo SEP valor FIM
const SEP: char = '\u{E001}';
const FIM: char = '\u{E002}';
const PEND: char = '\u{E003}'; // campo pendente: PEND campo FIM

#[derive(Debug, PartialEq)]
enum No {
    Texto(String),
    Campo(String),
    Se { cond: String, entao: Vec<No>, senao: Vec<No> },
}

fn analisar(src: &str) -> Vec<No> {
    let mut pos = 0;
    analisar_bloco(src, &mut pos, false).0
}

/// Lê nós até o fim ou até `{{senao}}`/`{{/se}}` (quando `dentro_se`).
/// Retorna (nós, terminador encontrado).
fn analisar_bloco(src: &str, pos: &mut usize, dentro_se: bool) -> (Vec<No>, &'static str) {
    let mut nos = Vec::new();
    loop {
        let resto = &src[*pos..];
        match resto.find("{{") {
            None => {
                if !resto.is_empty() {
                    nos.push(No::Texto(resto.to_string()));
                }
                *pos = src.len();
                return (nos, "");
            }
            Some(i) => {
                if i > 0 {
                    nos.push(No::Texto(resto[..i].to_string()));
                }
                let abre = *pos + i;
                let Some(f) = src[abre..].find("}}") else {
                    nos.push(No::Texto(src[abre..].to_string()));
                    *pos = src.len();
                    return (nos, "");
                };
                let tag = src[abre + 2..abre + f].trim();
                *pos = abre + f + 2;
                if let Some(cond) = tag.strip_prefix("#se ") {
                    let (entao, term) = analisar_bloco(src, pos, true);
                    let senao = if term == "senao" { analisar_bloco(src, pos, true).0 } else { Vec::new() };
                    nos.push(No::Se { cond: cond.trim().to_string(), entao, senao });
                } else if dentro_se && tag == "senao" {
                    return (nos, "senao");
                } else if dentro_se && tag == "/se" {
                    return (nos, "fim");
                } else {
                    nos.push(No::Campo(tag.to_string()));
                }
            }
        }
    }
}

fn como_texto(v: &Value) -> String {
    match v {
        Value::Null => String::new(),
        Value::Bool(b) => if *b { "sim".into() } else { "não".into() },
        Value::Number(n) => {
            let s = n.to_string();
            s.replace('.', ",") // padrão brasileiro
        }
        Value::String(s) => s.trim().to_string(),
        Value::Array(a) => {
            let itens: Vec<String> = a.iter().map(como_texto).filter(|s| !s.is_empty()).collect();
            match itens.len() {
                0 => String::new(),
                1 => itens[0].clone(),
                n => format!("{} e {}", itens[..n - 1].join(", "), itens[n - 1]),
            }
        }
        Value::Object(_) => String::new(),
    }
}

fn verdadeiro(v: Option<&Value>) -> bool {
    match v {
        None | Some(Value::Null) => false,
        Some(Value::Bool(b)) => *b,
        Some(Value::Number(n)) => n.as_f64().map_or(false, |x| x != 0.0),
        Some(Value::String(s)) => !s.trim().is_empty(),
        Some(Value::Array(a)) => !a.is_empty(),
        Some(Value::Object(o)) => !o.is_empty(),
    }
}

fn numero(v: Option<&Value>) -> Option<f64> {
    match v? {
        Value::Number(n) => n.as_f64(),
        Value::String(s) => s.trim().replace(',', ".").parse().ok(),
        _ => None,
    }
}

fn igual(v: Option<&Value>, alvo: &str) -> bool {
    let alvo = normalizar(alvo.trim().trim_matches('"'));
    match v {
        Some(Value::Array(a)) => a.iter().any(|x| normalizar(&como_texto(x)) == alvo),
        Some(x) => normalizar(&como_texto(x)) == alvo,
        None => alvo.is_empty(),
    }
}

fn avaliar(cond: &str, valores: &Map<String, Value>) -> bool {
    if let Some(c) = cond.strip_prefix("nao ") {
        return !avaliar(c.trim(), valores);
    }
    for op in ["!=", ">=", "<=", "=", ">", "<"] {
        if let Some((a, b)) = cond.split_once(op) {
            let v = valores.get(a.trim());
            let b = b.trim();
            return match op {
                "!=" => !igual(v, b),
                "=" => igual(v, b),
                _ => {
                    let (Some(x), Ok(y)) = (numero(v), b.replace(',', ".").parse::<f64>()) else { return false };
                    match op { ">" => x > y, "<" => x < y, ">=" => x >= y, _ => x <= y }
                }
            };
        }
    }
    verdadeiro(valores.get(cond.trim()))
}

fn expandir(nos: &[No], valores: &Map<String, Value>, saida: &mut String) {
    for no in nos {
        match no {
            No::Texto(t) => saida.push_str(t),
            No::Campo(c) => {
                let txt = valores.get(c).map(como_texto).unwrap_or_default();
                if txt.is_empty() {
                    saida.push(PEND);
                    saida.push_str(c);
                    saida.push(FIM);
                } else {
                    saida.push(INI);
                    saida.push_str(c);
                    saida.push(SEP);
                    saida.push_str(&txt);
                    saida.push(FIM);
                }
            }
            No::Se { cond, entao, senao } => {
                expandir(if avaliar(cond, valores) { entao } else { senao }, valores, saida)
            }
        }
    }
}

/// Arruma o texto depois de remover blocos condicionais: espaços duplos,
/// espaço antes de pontuação, linhas vazias em excesso.
fn limpar(s: &str) -> String {
    let mut linhas: Vec<String> = Vec::new();
    let mut vazias = 0;
    for linha in s.lines() {
        let mut l = String::with_capacity(linha.len());
        let mut anterior_espaco = false;
        for ch in linha.trim().chars() {
            if ch == ' ' || ch == '\t' {
                if !anterior_espaco { l.push(' '); }
                anterior_espaco = true;
            } else {
                if matches!(ch, ',' | '.' | ';' | ':' | ')') && l.ends_with(' ') { l.pop(); }
                l.push(ch);
                anterior_espaco = false;
            }
        }
        // ".." gerado por blocos opcionais
        while l.contains("..") && !l.contains("...") { l = l.replace("..", "."); }
        l = l.replace(",.", ".").replace(", .", ".");
        if l.is_empty() {
            vazias += 1;
            if vazias == 1 && !linhas.is_empty() { linhas.push(String::new()); }
        } else {
            vazias = 0;
            linhas.push(l);
        }
    }
    while linhas.last().map_or(false, |l| l.is_empty()) { linhas.pop(); }
    linhas.join("\n")
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(untagged)]
pub enum Segmento {
    Texto { t: String },
    Valor { c: String, v: String },
    Pendente { p: String },
}

pub fn renderizar_segmentos(modelo: &str, valores: &Map<String, Value>) -> Vec<Segmento> {
    let mut bruto = String::with_capacity(modelo.len() * 2);
    expandir(&analisar(modelo), valores, &mut bruto);
    let limpo = limpar(&bruto);

    let mut segs = Vec::new();
    let mut texto = String::new();
    let mut it = limpo.chars().peekable();
    while let Some(ch) = it.next() {
        if ch == INI || ch == PEND {
            if !texto.is_empty() { segs.push(Segmento::Texto { t: std::mem::take(&mut texto) }); }
            let mut campo = String::new();
            let mut valor = String::new();
            let mut no_valor = false;
            for x in it.by_ref() {
                if x == FIM { break; }
                if x == SEP { no_valor = true; continue; }
                if no_valor { valor.push(x) } else { campo.push(x) }
            }
            segs.push(if ch == PEND { Segmento::Pendente { p: campo } } else { Segmento::Valor { c: campo, v: valor } });
        } else {
            texto.push(ch);
        }
    }
    if !texto.is_empty() { segs.push(Segmento::Texto { t: texto }); }
    segs
}

/// `valores_json`: objeto JSON {campo: valor}. Retorna JSON com a lista de segmentos.
#[wasm_bindgen]
pub fn renderizar(modelo: &str, valores_json: &str) -> String {
    let valores: Map<String, Value> = serde_json::from_str(valores_json).unwrap_or_default();
    serde_json::to_string(&renderizar_segmentos(modelo, &valores)).unwrap_or_else(|_| "[]".into())
}

/// Lista os campos usados no texto-base (para validar os modelos no build).
#[wasm_bindgen]
pub fn campos_usados(modelo: &str) -> String {
    fn coletar(nos: &[No], out: &mut Vec<String>) {
        for no in nos {
            match no {
                No::Campo(c) => if !out.contains(c) { out.push(c.clone()) },
                No::Se { cond, entao, senao } => {
                    let c = cond.trim_start_matches("nao ");
                    let nome = c.split(['=', '!', '>', '<']).next().unwrap_or("").trim().to_string();
                    if !nome.is_empty() && !out.contains(&nome) { out.push(nome) }
                    coletar(entao, out);
                    coletar(senao, out);
                }
                No::Texto(_) => {}
            }
        }
    }
    let mut out = Vec::new();
    coletar(&analisar(modelo), &mut out);
    serde_json::to_string(&out).unwrap()
}

// ---------------------------------------------------------------- busca

pub fn normalizar(s: &str) -> String {
    s.chars()
        .flat_map(|c| c.to_lowercase())
        .map(|c| match c {
            'á' | 'à' | 'â' | 'ã' | 'ä' => 'a',
            'é' | 'è' | 'ê' | 'ë' => 'e',
            'í' | 'ì' | 'î' | 'ï' => 'i',
            'ó' | 'ò' | 'ô' | 'õ' | 'ö' => 'o',
            'ú' | 'ù' | 'û' | 'ü' => 'u',
            'ç' => 'c',
            'ñ' => 'n',
            c if c.is_alphanumeric() => c,
            _ => ' ',
        })
        .collect()
}

/// Distância de edição limitada (Levenshtein), para tolerar erro de digitação.
fn distancia(a: &[char], b: &[char]) -> usize {
    let mut prev: Vec<usize> = (0..=b.len()).collect();
    let mut cur = vec![0; b.len() + 1];
    for (i, ca) in a.iter().enumerate() {
        cur[0] = i + 1;
        for (j, cb) in b.iter().enumerate() {
            let custo = if ca == cb { 0 } else { 1 };
            cur[j + 1] = (prev[j] + custo).min(prev[j + 1] + 1).min(cur[j] + 1);
        }
        std::mem::swap(&mut prev, &mut cur);
    }
    prev[b.len()]
}

fn pontuar_token(token: &str, palavras: &[String]) -> u32 {
    let tc: Vec<char> = token.chars().collect();
    let mut melhor = 0;
    for p in palavras {
        let s = if p == token {
            12
        } else if p.starts_with(token) {
            8
        } else if token.len() >= 3 && p.contains(token) {
            5
        } else if tc.len() >= 4 {
            // erro de digitação contra o início da palavra
            let pc: Vec<char> = p.chars().take(tc.len()).collect();
            if pc.len() + 1 >= tc.len() && distancia(&tc, &pc) <= 1 { 3 } else { 0 }
        } else {
            0
        };
        melhor = melhor.max(s);
        if melhor == 12 { break; }
    }
    melhor
}

struct Doc {
    id: String,
    titulo: Vec<String>,
    resto: Vec<String>,
}

#[wasm_bindgen]
pub struct Buscador {
    docs: Vec<Doc>,
}

#[derive(serde::Deserialize)]
struct Entrada {
    id: String,
    titulo: String,
    #[serde(default)]
    chaves: String,
}

#[derive(Serialize)]
struct Achado<'a> {
    id: &'a str,
    pontos: u32,
}

fn palavras(s: &str) -> Vec<String> {
    normalizar(s).split_whitespace().map(String::from).collect()
}

#[wasm_bindgen]
impl Buscador {
    /// `json`: [{id, titulo, chaves}] — chaves = sinônimos, tags, região, implantes...
    #[wasm_bindgen(constructor)]
    pub fn new(json: &str) -> Buscador {
        let entradas: Vec<Entrada> = serde_json::from_str(json).unwrap_or_default();
        Buscador {
            docs: entradas
                .into_iter()
                .map(|e| Doc { titulo: palavras(&e.titulo), resto: palavras(&e.chaves), id: e.id })
                .collect(),
        }
    }

    /// Retorna JSON [{id, pontos}] ordenado por relevância. Todos os termos precisam casar.
    pub fn buscar(&self, consulta: &str, limite: usize) -> String {
        let tokens = palavras(consulta);
        let mut achados: Vec<Achado> = self
            .docs
            .iter()
            .filter_map(|d| {
                let mut total = 0;
                for t in &tokens {
                    let s = (pontuar_token(t, &d.titulo) * 2).max(pontuar_token(t, &d.resto));
                    if s == 0 { return None; }
                    total += s;
                }
                Some(Achado { id: &d.id, pontos: total })
            })
            .collect();
        achados.sort_by(|a, b| b.pontos.cmp(&a.pontos));
        achados.truncate(limite);
        serde_json::to_string(&achados).unwrap()
    }
}

// ---------------------------------------------------------------- testes

#[cfg(test)]
mod testes {
    use super::*;
    use serde_json::json;

    fn texto(modelo: &str, v: Value) -> String {
        renderizar_segmentos(modelo, v.as_object().unwrap())
            .into_iter()
            .map(|s| match s {
                Segmento::Texto { t } => t,
                Segmento::Valor { v, .. } => v,
                Segmento::Pendente { p } => format!("[{p}]"),
            })
            .collect()
    }

    #[test]
    fn campos_e_pendentes() {
        assert_eq!(texto("Placa de {{furos}} furos, lado {{lado}}.", json!({"furos": 4})), "Placa de 4 furos, lado [lado].");
    }

    #[test]
    fn condicionais() {
        let m = "Fixação.{{#se compressao}} Parafuso de compressão.{{/se}}{{#se lado = direito}} D{{senao}} E{{/se}}";
        assert_eq!(texto(m, json!({"compressao": true, "lado": "Direito"})), "Fixação. Parafuso de compressão. D");
        assert_eq!(texto(m, json!({"compressao": false, "lado": "esquerdo"})), "Fixação. E");
    }

    #[test]
    fn numericos_e_listas() {
        let m = "{{#se tad > 25}}ATENÇÃO TAD{{senao}}TAD ok{{/se}}: {{itens}}";
        assert_eq!(texto(m, json!({"tad": "27", "itens": ["a", "b", "c"]})), "ATENÇÃO TAD: a, b e c");
        assert_eq!(texto(m, json!({"tad": 20, "itens": ["a"]})), "TAD ok: a");
        assert_eq!(texto("{{x}}", json!({"x": 2.5})), "2,5");
    }

    #[test]
    fn aninhado_e_limpeza() {
        let m = "A{{#se x}} B {{#se y}}C{{/se}}{{/se}} .\n\n\n\nD  ,  E";
        assert_eq!(texto(m, json!({"x": true})), "A B.\n\nD, E");
    }

    #[test]
    fn campos_listados() {
        assert_eq!(campos_usados("{{a}} {{#se nao b}}{{c}}{{/se}} {{#se d > 3}}{{/se}}"), r#"["a","b","c","d"]"#);
    }

    #[test]
    fn busca() {
        let b = Buscador::new(r#"[
          {"id":"dhs","titulo":"DHS – fratura transtrocantérica","chaves":"quadril femur proximal placa parafuso deslizante"},
          {"id":"radio","titulo":"Placa volar – rádio distal","chaves":"punho henry"},
          {"id":"atq","titulo":"Artroplastia total do quadril","chaves":"atq protese"}
        ]"#);
        assert!(b.buscar("transtroc", 5).starts_with(r#"[{"id":"dhs""#));
        assert!(b.buscar("radio", 5).starts_with(r#"[{"id":"radio""#)); // sem acento
        assert!(b.buscar("quadrl", 5).contains("atq")); // erro de digitação
        assert_eq!(b.buscar("quadril placa", 5), r#"[{"id":"dhs","pontos":24}]"#);
    }
}
