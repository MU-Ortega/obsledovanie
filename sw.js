var V='obsledovanie-v7',ASR='obs-asr-1';
var FILES=['./','./index.html','./lang.js','./font/draft-italic.woff2','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
var EXTRA=['./asr/models.json','./asr/worker.js'];
/* заголовки изоляции нужны, чтобы распознавание считалось в несколько потоков */
function iso(r){if(!r||r.status===0||r.type==='opaque')return r;var h=new Headers(r.headers);h.set('Cross-Origin-Opener-Policy','same-origin');h.set('Cross-Origin-Embedder-Policy','require-corp');h.set('Cross-Origin-Resource-Policy','same-origin');return new Response(r.body,{status:r.status,statusText:r.statusText,headers:h})}
self.addEventListener('install',function(e){e.waitUntil(caches.open(V).then(function(c){return c.addAll(FILES.map(function(f){return new Request(f,{cache:'reload'})})).then(function(){return Promise.all(EXTRA.map(function(f){return c.add(f).catch(function(){})}))})}).then(function(){return self.skipWaiting()}))});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k.indexOf('obsledovanie-')===0&&k!==V}).map(function(k){return caches.delete(k)}))}).then(function(){return self.clients.claim()}))});
self.addEventListener('fetch',function(e){
  var r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin)return;
  if(/\/asr\/.+\//.test(u.pathname)){ /* модель и движок: только из своего кэша, иначе сеть */
    e.respondWith(caches.open(ASR).then(function(c){return c.match(r.url)}).then(function(m){return m||fetch(r)}).then(iso));return}
  e.respondWith(fetch(r.mode==='navigate'?r.url:r,{cache:'no-cache'}).then(function(resp){if(resp&&resp.ok){var cp=resp.clone();caches.open(V).then(function(c){c.put(r,cp)})}return resp}).catch(function(){return caches.match(r).then(function(m){return m||(r.mode==='navigate'?caches.match('./index.html'):Response.error())})}).then(iso))
});
