# Evolucionador

Evoluções, descrições cirúrgicas e receitas de ortopedia: escolha o modelo, ajuste os campos que mudam, copie e cole no prontuário.

Roda inteiro no navegador, funciona offline depois da primeira visita e não envia dados a servidor algum. Só favoritos, recentes e preferências técnicas das cirurgias ficam salvos no navegador. Mesmo assim, **não digite nome, prontuário ou outro dado que identifique o paciente**.

> Ferramenta de apoio à redação. Os textos vêm preenchidos para um cenário normal: quem assina deve conferir cada item com o que foi de fato examinado e realizado.

## Rodar

Precisa de Node LTS, Rust (alvo `wasm32-unknown-unknown`) e `wasm-pack`.

```bash
npm install
npm run dev
npm test        # depois de um build ou dev, que compila o WASM
```

## Criar um modelo

Adicione um `.yaml` em `conteudo/`. O build falha se o texto citar um campo que não existe.

- `{{campo}}`: valor do campo; vazio aparece como pendente
- `{{#se campo}} … {{senao}} … {{/se}}`: trecho condicional; aceita `=`, `!=`, `>`, `<` e `nao`
- Medidas intraoperatórias (TAD, sangramento, tamanhos) ficam sem padrão

Há também dois formatos curtos, em listas, expandidos por `ferramentas/fichas.ts`:

- `conteudo/cirurgias/`: diagnóstico, posição, campos e `passos` (uma frase curta por tempo cirúrgico)
- `conteudo/fraturas/`: exame, RX, classificações com conduta por grau, critérios de tratamento e o motivo

Campo que descreve um achado do paciente vai no grupo `Achados do caso`: não é salvo como preferência.

As condutas sugeridas são apoio à decisão, com a fonte citada em cada modelo. O médico escolhe a conduta: ela nunca vem marcada.

## Estrutura

- `conteudo/`: modelos
- `crates/motor/`: renderização e busca em Rust, compiladas para WebAssembly
- `src/`: interface em SolidJS; navegador anatômico em Three.js
- `ferramentas/livro.py`: leitura local dos livros. PDFs e trechos dos livros não entram no repositório.
