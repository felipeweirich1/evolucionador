"""Ferramenta local de leitura dos livros-base (PDFs ficam fora do repositório).
uso: livro.py toc  <pdf> [filtro]
     livro.py ler  <pdf> <pag_ini> <pag_fim>     (páginas 1-indexadas)
     livro.py busca <pdf> <termo> [max]
"""
import sys, pymupdf
cmd, pdf = sys.argv[1], sys.argv[2]
doc = pymupdf.open(pdf)
if cmd == "toc":
    f = sys.argv[3].lower() if len(sys.argv) > 3 else None
    for lvl, title, page in doc.get_toc():
        if lvl <= 2 or (f and f in title.lower()):
            if not f or f in title.lower():
                print(f"{'  '*(lvl-1)}{title} -> p{page}")
elif cmd == "ler":
    a, b = int(sys.argv[3]), int(sys.argv[4])
    for p in range(a - 1, min(b, doc.page_count)):
        print(f"\n=== p{p+1} ===\n" + doc[p].get_text())
elif cmd == "busca":
    termo, mx = sys.argv[3].lower(), int(sys.argv[4]) if len(sys.argv) > 4 else 30
    n = 0
    for i, pg in enumerate(doc):
        if termo in pg.get_text().lower():
            print(f"p{i+1}"); n += 1
            if n >= mx: break
