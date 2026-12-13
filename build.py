"""Gera a pasta site/ (versão publicada) a partir de app/.
Achata css/, js/ e icons/ na raiz, copia js/vendor/ e põe ?v=VERSÃO nos módulos e no CSS
para o celular nunca misturar arquivos antigos e novos. Também grava a versão no service worker
(nome do cache e URLs do precache) e os cabeçalhos de segurança (_headers).
Uso: python build.py
Contato da política/termos (opcional): defina as variáveis de ambiente LUNEA_EMAIL e LUNEA_CONTROLADOR
para trocar os marcadores [EMAIL_DE_CONTATO] e [NOME_DO_CONTROLADOR] em site/ (app/ não é alterado)."""
import html, os, re, shutil, sys

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')

SRC, DST = 'app', 'site'
V = re.search(r"const VERSION = '([^']+)'", open(f'{SRC}/js/app.js', encoding='utf-8').read()).group(1)
# não vão para o site: documentação interna, configuração e arquivos sem uso
SKIP = {'package.json', 'package-lock.json', 'README.md', 'maskable.svg'}

shutil.rmtree(DST, ignore_errors=True)
os.makedirs(f'{DST}/vendor')
for d in ['', 'css', 'js', 'icons']:
    base = os.path.join(SRC, d)
    for f in os.listdir(base):
        p = os.path.join(base, f)
        if os.path.isfile(p) and f not in SKIP and not f.endswith('.md') and not f.startswith('.'):
            shutil.copy(p, os.path.join(DST, f))
# .well-known/ (assetlinks.json do app Android, quando existir)
if os.path.isdir(f'{SRC}/.well-known'):
    shutil.copytree(f'{SRC}/.well-known', f'{DST}/.well-known')
for f in os.listdir(f'{SRC}/js/vendor'):
    shutil.copy(f'{SRC}/js/vendor/{f}', f'{DST}/vendor/{f}')

def edit(f, fn):
    p = os.path.join(DST, f)
    s = open(p, encoding='utf-8').read()
    open(p, 'w', encoding='utf-8', newline='').write(fn(s))

# Tira css/, js/ e icons/ só de caminhos relativos entre aspas/atributos (ex.: "css/styles.css",
# 'js/vendor/jspdf.umd.min.js'); textos e URLs externas ficam intactos.
STRIP = re.compile(r'''(?<=["'(=])(?:\./)?(?:css|js|icons)/(?=(?:vendor/)?[\w.-]+\.(?:css|js|png|svg|woff2|webmanifest)\b)''')
strip = lambda s: STRIP.sub('', s)
edit('index.html', lambda s: strip(s).replace('href="styles.css"', f'href="styles.css?v={V}"').replace('src="app.js"', f'src="app.js?v={V}"'))
for f in ('manifest.webmanifest', 'privacidade.html', 'termos.html'):
    edit(f, strip)

# service worker: caminhos achatados, cache com o nome da versão e precache com as mesmas URLs (?v=) que o site pede
def sw(s):
    s, n1 = re.subn(r"const CACHE = '[^']*'", f"const CACHE = 'lunea-{V}'", strip(s))
    s, n2 = re.subn(r"const VQ = '[^']*'", f"const VQ = '?v={V}'", s)
    if n1 != 1 or n2 != 1:
        sys.exit('ERRO: app/sw.js precisa ter exatamente um "const CACHE = \'...\'" e um "const VQ = \'...\'".')
    return s
edit('sw.js', sw)

# imports relativos entre módulos (estáticos ou dinâmicos, aspas simples ou duplas) ganham ?v=VERSÃO
IMPORT = re.compile(r'''((?:from|import)\s*\(?\s*['"]\./[\w.-]+\.js)(['"])''')
for f in os.listdir(DST):
    if f.endswith('.js') and f != 'sw.js':
        edit(f, lambda s: IMPORT.sub(rf'\1?v={V}\2', s))

# contato da política e dos termos: troca os marcadores quando as variáveis de ambiente existem
MARKS = {'[EMAIL_DE_CONTATO]': os.environ.get('LUNEA_EMAIL', '').strip(), '[NOME_DO_CONTROLADOR]': os.environ.get('LUNEA_CONTROLADOR', '').strip()}
if MARKS['[EMAIL_DE_CONTATO]'] and not re.fullmatch(r'[\w.+-]+@[\w-]+(\.[\w-]+)+', MARKS['[EMAIL_DE_CONTATO]']):
    sys.exit('ERRO: LUNEA_EMAIL não parece um e-mail válido.')
left = {}
for f in sorted(os.listdir(DST)):
    if not f.endswith(('.html', '.js', '.webmanifest')):
        continue
    p = os.path.join(DST, f)
    s = open(p, encoding='utf-8').read()
    t = s
    for mark, val in MARKS.items():
        if val:
            t = t.replace(mark, html.escape(val))
    if t != s:
        open(p, 'w', encoding='utf-8', newline='').write(t)
    for mark in MARKS:
        if mark in t:
            left.setdefault(mark, []).append(f)

# cabeçalhos de segurança e cache do Cloudflare Pages (não valem para as respostas de /api/*, que são Functions)
CSP = '; '.join([
    "default-src 'self'",
    "script-src 'self' https://accounts.google.com/gsi/client",            # módulos do app, jsPDF e botão do Google
    "frame-src https://accounts.google.com/gsi/",                          # o botão do Google é um iframe
    "connect-src 'self' https://accounts.google.com/gsi/",
    "img-src 'self' data: blob: https://*.googleusercontent.com",          # foto do perfil Google
    "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style https://fonts.googleapis.com",  # o app usa style= nos modelos
    "font-src 'self' https://fonts.gstatic.com",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://appleid.apple.com",
    "frame-ancestors 'none'",
])
open(f'{DST}/_headers', 'w', encoding='utf-8', newline='\n').write(f"""/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Cross-Origin-Opener-Policy: same-origin-allow-popups
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Content-Security-Policy: {CSP}
/sw.js
  Cache-Control: no-cache
/index.html
  Cache-Control: no-cache
""")
print(f'site/ gerado (versão {V}, cache lunea-{V}):', len(os.listdir(DST)), 'itens')
if left:
    bar = '!' * 78
    print(f'\n{bar}\n!!  AVISO: NÃO PUBLIQUE ASSIM. Ainda há marcadores sem preencher em site/:')
    for mark, files in left.items():
        print(f'!!    {mark}  em  {", ".join(files)}')
    print('!!  Defina as variáveis de ambiente e gere de novo, por exemplo (PowerShell):')
    print('!!    $env:LUNEA_EMAIL = "contato@seu-dominio"; $env:LUNEA_CONTROLADOR = "Nome completo ou razão social"')
    print(f'!!    python build.py\n{bar}')
