"""Gera a pasta site/ (versão publicada) a partir de app/.
Achata css/, js/ e icons/ na raiz, copia js/vendor/ e põe ?v=VERSÃO nos módulos e no CSS
para o celular nunca misturar arquivos antigos e novos. Uso: python build.py"""
import os, re, shutil

SRC, DST = 'app', 'site'
V = re.search(r"const VERSION = '([^']+)'", open(f'{SRC}/js/app.js', encoding='utf-8').read()).group(1)

shutil.rmtree(DST, ignore_errors=True)
os.makedirs(f'{DST}/vendor')
for d in ['', 'css', 'js', 'icons']:
    base = os.path.join(SRC, d)
    for f in os.listdir(base):
        p = os.path.join(base, f)
        if os.path.isfile(p) and f not in ('package.json',):
            shutil.copy(p, os.path.join(DST, f))
# .well-known/ (assetlinks.json do app Android, quando existir)
if os.path.isdir(f'{SRC}/.well-known'):
    shutil.copytree(f'{SRC}/.well-known', f'{DST}/.well-known')
for f in os.listdir(f'{SRC}/js/vendor'):
    shutil.copy(f'{SRC}/js/vendor/{f}', f'{DST}/vendor/{f}')

def edit(f, fn):
    p = os.path.join(DST, f)
    s = open(p, encoding='utf-8').read()
    open(p, 'w', encoding='utf-8').write(fn(s))

strip = lambda s: s.replace('css/', '').replace('js/', '').replace('icons/', '')
edit('index.html', lambda s: strip(s).replace('href="styles.css"', f'href="styles.css?v={V}"').replace('src="app.js"', f'src="app.js?v={V}"'))
for f in ('manifest.webmanifest', 'sw.js', 'privacidade.html', 'termos.html'):
    edit(f, strip)
for f in os.listdir(DST):
    if f.endswith('.js') and f != 'sw.js':
        edit(f, lambda s: re.sub(r"from '\./([a-z]+)\.js'", lambda m: f"from './{m.group(1)}.js?v={V}'", s))

# cabeçalhos de segurança e cache do Cloudflare Pages
open(f'{DST}/_headers', 'w').write("""/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Cross-Origin-Opener-Policy: same-origin-allow-popups
/sw.js
  Cache-Control: no-cache
/index.html
  Cache-Control: no-cache
""")
print(f'site/ gerado (versão {V}):', len(os.listdir(DST)), 'itens')
