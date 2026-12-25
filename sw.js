/* Guarda o jogo no aparelho. Sem internet, o modo "Um celular só" continua funcionando. */
const CASCA = 'quiz-casca-v5', FONTES = 'quiz-fontes';
const ARQUIVOS = ['./', './config.js', './manifest.webmanifest', './favicon-32.png', './icone-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CASCA).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('quiz-casca-') && k !== CASCA).map(k => caches.delete(k)))).then(() => self.clients.claim())));
/* Arquivos do jogo: internet primeiro, para receber as atualizações. */
async function jogo(req) {
  const c = await caches.open(CASCA), chave = req.mode === 'navigate' ? './' : req;
  try { const r = await fetch(req); if (r.ok) c.put(chave, r.clone()); return r; }
  catch (e) { return (await c.match(chave)) || Response.error(); }
}
async function fonte(req) {
  const c = await caches.open(FONTES), tem = await c.match(req);
  if (tem) return tem;
  const r = await fetch(req); if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r;
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.origin === location.origin) e.respondWith(jogo(e.request));
  else if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) e.respondWith(fonte(e.request));
});
