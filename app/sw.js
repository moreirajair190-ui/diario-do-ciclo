// Service worker: rede primeiro (recebe atualizações) com cópia em cache para funcionar offline.
// O build.py troca o nome do cache por 'lunea-VERSÃO' e VQ por '?v=VERSÃO' (as mesmas URLs que o site publicado pede).
const CACHE = 'lunea-dev';
const VQ = '';
// Arquivos que o build publica com ?v=VERSÃO.
const VERSIONED = [
  'css/styles.css',
  'js/app.js', 'js/data.js', 'js/cpass.js', 'js/charts.js', 'js/learn.js', 'js/demo.js', 'js/pdf.js', 'js/cloud.js', 'js/state.js',
];
// 'index.html' fica de fora: a página inicial é './' (no Cloudflare Pages /index.html só redireciona para /).
const ASSETS = [
  'manifest.webmanifest', 'privacidade.html', 'termos.html',
  'js/vendor/jspdf.umd.min.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
];
// Núcleo: sem ele o app não abre offline, então a instalação só vale se todos entrarem no cache.
const CORE = ['./', ...VERSIONED.map((u) => u + VQ)];

// Guarda um arquivo no cache. Resposta redirecionada (ex.: /privacidade.html -> /privacidade) não pode ser
// entregue a uma navegação, então guardamos uma cópia "limpa" na URL pedida e na URL final.
async function precache(c, u) {
  const res = await fetch(u, { cache: 'no-cache' });
  if (!res.ok) throw new Error(u);
  if (!res.redirected) return c.put(u, res);
  const body = await res.blob();
  const clean = () => new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
  await c.put(res.url, clean());
  return c.put(u, clean());
}

self.addEventListener('install', (e) => {
  // O núcleo é obrigatório: se algum arquivo falhar, a instalação é rejeitada e a versão anterior (com o cache dela)
  // continua valendo. Os opcionais usam allSettled: entram no cache no primeiro uso online.
  e.waitUntil(caches.open(CACHE)
    .then((c) => Promise.all(CORE.map((u) => precache(c, u))).then(() => Promise.allSettled(ASSETS.map((u) => precache(c, u)))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok && !res.redirected) {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {}));
        }
        return res;
      })
      .catch(async () => {
        const c = await caches.open(CACHE);
        // busca exata primeiro; depois ignorando ?v= (ou outra query)
        const hit = (await c.match(e.request)) || (await c.match(e.request, { ignoreSearch: true }));
        if (hit) return hit;
        // só navegações recebem a página inicial; script, CSS e imagem que faltam dão erro de rede
        if (e.request.mode === 'navigate') return (await c.match('./')) || Response.error();
        return Response.error();
      })
  );
});
