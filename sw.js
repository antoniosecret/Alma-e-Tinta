/* Guarda o jogo inteiro no aparelho. Sem internet, "Neste aparelho" funciona normalmente. */
const CASCA = 'quiz-casca-v42', FONTES = 'quiz-fontes';
const ARQUIVOS = ['./', './config.js', './manifest.webmanifest', './favicon-32.png', './icone-192.png', './icone-512.png', './apple-touch-icon.png', './icone-recorte.png'];
const IGUAL = { ignoreVary: true };
/* As letras do site vêm do Google: guarda todas já na primeira visita. Se falhar, o jogo usa as do celular. */
async function guardaFontes() {
  try {
    const casca = await caches.open(CASCA), f = await caches.open(FONTES), html = await (await casca.match('./')).text();
    const folhas = [...new Set(html.match(/https:\/\/fonts\.googleapis\.com\/css2\?[^'"\\)\s]+/g) || [])];
    await Promise.all(folhas.map(async u => {
      const r = await fetch(u); if (!r.ok) return; await f.put(u, r.clone());
      const css = await r.text(), partes = css.split('/*').filter(p => /^\s*latin\s*\*\//.test(p));
      const arqs = [...new Set(partes.join('').match(/https:\/\/fonts\.gstatic\.com\/[^)'"\s]+/g) || [])];
      await Promise.all(arqs.map(async a => { if (await f.match(a, IGUAL)) return; const x = await fetch(a); if (x.ok) await f.put(a, x); }));
    }));
  } catch (e) {}
}
self.addEventListener('install', e => e.waitUntil(caches.open(CASCA).then(c => c.addAll(ARQUIVOS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('quiz-casca-') && k !== CASCA).map(k => caches.delete(k)))).then(() => self.clients.claim()).then(guardaFontes)));
/* Arquivos do jogo: internet primeiro, para receber as atualizações. Se demorar 4 segundos, abre o que está guardado. */
async function jogo(req, evento) {
  const c = await caches.open(CASCA), chave = req.mode === 'navigate' ? './' : req;
  const rede = fetch(req).then(async r => { if (r.ok) await c.put(chave, r.clone()); return r; });
  evento.waitUntil(rede.catch(() => {}));
  const tem = await c.match(chave, IGUAL);
  if (!tem) return rede.catch(() => Response.error());
  return Promise.race([rede.catch(() => tem), new Promise(ok => setTimeout(ok, 4000, tem))]);
}
async function fonte(req) {
  const c = await caches.open(FONTES), tem = await c.match(req.url, IGUAL);
  if (tem) return tem;
  const r = await fetch(req); if (r.ok || r.type === 'opaque') c.put(req.url, r.clone()); return r;
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.origin === location.origin) e.respondWith(jogo(e.request, e));
  else if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) e.respondWith(fonte(e.request));
});
