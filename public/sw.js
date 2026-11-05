// Sem internet, a página abre com os telefones em vez do erro do navegador.
// ponytail: não guarda nada (nem relato, nem página, nem caches): só responde quando a rede falha. Para desligar, publique este arquivo com self.registration.unregister() no activate.
const LIGAR = [
  ['Emergência', [['190', 'Polícia Militar', '190'], ['192', 'SAMU', '192'], ['193', 'Bombeiros', '193'], ['153', 'Defesa Civil', '153'], ['180', 'Central da Mulher', '180']]],
  ['Serviços', [['+558835232044', 'SAAEC, água', '(88) 3523-2044'], ['08001950300', 'Ambiental, esgoto', '0800 195 0300'], ['08002850196', 'Enel, energia', '0800 285 0196'], ['+558835217082', 'Ouvidoria da Prefeitura', '(88) 3521-7082']]],
];
const PAGINA = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"><title>Sem internet · Alerta Cariri</title><script>var t=/(?:^|; )ac-tema=(light|dark)/.exec(document.cookie);if(t)document.documentElement.className=t[1]==='light'?'claro':'escuro'</script><style>
:root{--f:#F4F2ED;--t:#15191D;--m:#57616B;--l:#DEDAD2;--a:#B8321A;color-scheme:light}
@media (prefers-color-scheme:dark){:root:not(.claro){--f:#0B0E12;--t:#F2F4F6;--m:#9AA3AC;--l:#2A3239;--a:#FF7A5F;color-scheme:dark}}
:root.escuro{--f:#0B0E12;--t:#F2F4F6;--m:#9AA3AC;--l:#2A3239;--a:#FF7A5F;color-scheme:dark}
*{box-sizing:border-box}body{margin:0;background:var(--f);color:var(--t);font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:30rem;margin:auto;padding:2.5rem 1.25rem 3rem}h1{margin:0;font-size:2rem;line-height:1.15;letter-spacing:-.02em}p{margin:.75rem 0 0;color:var(--m)}
h2{margin:2rem 0 .25rem;font-size:1rem}ul{list-style:none;margin:0;padding:0}li{border-bottom:1px solid var(--l)}
li a{display:flex;justify-content:space-between;gap:1rem;flex-wrap:wrap;padding:.8rem 0;color:inherit;text-decoration:none}li b{color:var(--a);white-space:nowrap}
.b{display:inline-block;margin-top:1.25rem;padding:.7rem 1.25rem;border:1px solid var(--t);border-radius:99px;color:inherit;font-weight:600;text-decoration:none}
</style></head><body><main><h1>Sem internet</h1><p>Esta página do Alerta Cariri precisa de internet. O telefone funciona sem ela.</p><a class="b" href="">Tentar de novo</a>
${LIGAR.map(([t, l]) => `<h2>${t}</h2><ul>${l.map(([n, q, c]) => `<li><a href="tel:${n}"><span>${q}</span><b>${c}</b></a></li>`).join('')}</ul>`).join('')}
</main><script>addEventListener('online',function(){location.reload()})</script></body></html>`;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => { await self.registration.navigationPreload?.enable(); await self.clients.claim(); })()));
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith((async () => {
    try { return (await e.preloadResponse) || (await fetch(e.request)); }
    catch { return new Response(PAGINA, { headers: { 'content-type': 'text/html; charset=utf-8' } }); }
  })());
});
