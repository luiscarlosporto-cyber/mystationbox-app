// Abrir com o que está guardado (12/12/2026): ao instalar-se, cada versão guarda a app inteira no aparelho e a app abre logo,
// sem esperar pela rede. A versão nova descarrega-se em segundo plano e só entra quando a página pede («ativar»): sozinha se
// ninguém estiver a escrever, senão pela faixa «Atualizar». Os dados (Supabase) são de outro endereço: não passam por aqui.
const CACHE = 'mystationbox-v320';
const VERSAO = 'versao_atual.txt';   // só existe aqui: diz à página que versão está a correr no aparelho
const EXTRA = ['manifest.webmanifest', 'marca_pdf.png', 'icone-64.png', 'icone-192.png'];   // pedidos pelo código, não pela página
// O ensaio e o próprio sw.js vão sempre à rede (o ensaio muda sem mudar a versão; o sw.js diz qual é a versão publicada).
function aRede(u) { return /\/ensaio\//.test(u.pathname) || /\/sw\.js$/.test(u.pathname); }
async function guardarTudo() {
  const c = await caches.open(CACHE);
  const pag = await fetch('./', {cache: 'reload'});
  if (!pag.ok) throw new Error('página ' + pag.status);   // sem a página não se instala: fica a versão anterior e tenta-se depois
  const html = await pag.clone().text();
  await c.put('./', pag.clone()); await c.put('index.html', pag);
  const lista = new Set(EXTRA);
  for (const m of html.matchAll(/(?:src|href)="([^"#:]+)"/g)) if (!m[1].startsWith('..')) lista.add(m[1]);
  // um ficheiro que falhe não impede a instalação: é pedido à rede quando for preciso
  await Promise.allSettled([...lista].map(f => fetch(f, {cache: 'reload'}).then(r => { if (r.ok) return c.put(f, r); })));
}
self.addEventListener('install', e => e.waitUntil(guardarTudo()));
self.addEventListener('message', e => { if (e.data === 'ativar') self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin || !u.pathname.startsWith(new URL(self.registration.scope).pathname) || aRede(u)) return;
  if (u.pathname.endsWith('/' + VERSAO))
    return e.respondWith(new Response(CACHE.replace(/\D/g, ''), {headers: {'Content-Type': 'text/plain', 'Cache-Control': 'no-store'}}));
  e.respondWith(caches.open(CACHE).then(c => c.match(r, {ignoreSearch: r.mode === 'navigate'}).then(guardado => guardado ||
    fetch(r).then(res => { if (res.ok && res.type === 'basic') c.put(r, res.clone()); return res; })
      .catch(() => c.match(r, {ignoreSearch: true})))));
});

/* Notificações push (Ponto Digital e Avarias, 25/11/2026): um só recetor para as duas, com a mesma chave VAPID e as mesmas
   subscrições (msb_ponto_push). Carga: {titulo, corpo, url, tag, critica}. As do Ponto (tag «ponto…») e as avarias críticas
   ficam no ecrã até serem vistas; tocar abre a app no sítio certo (Ponto Digital ou a ficha da avaria). */
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = {corpo: e.data && e.data.text()}; }
  const tag = d.tag || 'ponto', ponto = /^ponto/.test(tag);
  e.waitUntil(self.registration.showNotification(d.titulo || 'mystationbox', {
    body: d.corpo || '', icon: 'icone-192.png', badge: 'icone-64.png', tag, renotify: true,
    requireInteraction: ponto || !!d.critica, vibrate: d.critica ? [300, 120, 300, 120, 300] : [200],
    data: {url: d.url || './', msb: ponto ? 'ponto' : 'avaria'}}));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const dados = e.notification.data || {}, url = new URL(dados.url || './', self.registration.scope).href;
  e.waitUntil(clients.matchAll({type: 'window', includeUncontrolled: true}).then(cs => {
    for (const c of cs) if (c.url.startsWith(self.registration.scope)) { c.postMessage({msb: dados.msb || 'ponto', tipo: 'abrir', url}); return c.focus(); }
    return clients.openWindow(url);
  }));
});
