// FUSAYA · actualización automática al abrir. Solo se almacenan recursos públicos.
const RELEASE='2026.12.30.33';
const CACHE='fusaya-static-conductor-v33';
const SCOPE=new URL(self.registration.scope);
const PUBLICOS=new Set([
 '/fusaya-admin-app/estilo.css','/fusaya-admin-app/comun.js','/fusaya-admin-app/workflow.css',
 '/fusaya-admin-app/install-onboarding.css','/fusaya-admin-app/icon-192.png','/fusaya-admin-app/icon-512.png',
 '/fusaya-admin-app/admin/admin.js','/fusaya-admin-app/conductor/portal.js',
 '/fusaya-admin-app/conductor/piloto.css','/fusaya-admin-app/conductor/document-scan.css',
 '/fusaya-admin-app/conductor/document-scan.js','/fusaya-admin-app/conductor/scanner.js',
 '/fusaya-admin-app/contabilidad/panel.js'
]);
const esRecursoPublico=u=>u.origin===self.location.origin&&PUBLICOS.has(u.pathname)&&/^\?v=\d+$/.test(u.search);
const tipoPublico=r=>r.ok&&/^(?:image\/png|text\/css|(?:text|application)\/javascript)(?:;|$)/i.test(r.headers.get('content-type')||'');
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 try{await Promise.all((await caches.keys()).filter(k=>k!==CACHE&&(k.startsWith('fusaya-static-conductor-')||['fusaya-static-v7','fusaya-static-v8'].includes(k))).map(k=>caches.delete(k)))}catch{}
 await self.clients.claim();
})()));
self.addEventListener('message',e=>{if(e.data?.type==='FUSAYA_VERSION')e.ports?.[0]?.postMessage({release:RELEASE})});
self.addEventListener('fetch',e=>{
 const r=e.request;if(r.method!=='GET')return;
 const u=new URL(r.url);
 if(r.mode==='navigate'){
  e.respondWith((async()=>{
   try{
    // Solo el inicio instalado: evita caché intermedia conservando la URL oficial y sus parámetros.
    if(u.origin===self.location.origin&&(u.pathname===SCOPE.pathname||u.pathname===SCOPE.pathname+'index.html')){
     u.searchParams.set('_fy_actualizar',String(Date.now()));
     return await fetch(u.href,{cache:'no-store',credentials:'same-origin',redirect:'follow'});
    }
    return await fetch(r,{cache:'no-store'});
   }catch{
    return new Response('Conéctate a internet y vuelve a abrir FUSAYA. Tu sesión no se ha eliminado.',{status:503,headers:{'Content-Type':'text/plain;charset=utf-8','Cache-Control':'no-store'}});
   }
  })());return;
 }
 if(!esRecursoPublico(u))return;
 e.respondWith((async()=>{
  let cache;try{cache=await caches.open(CACHE)}catch{}
  // Online primero para JS/CSS. Una imagen versionada puede usar su copia local.
  if((r.destination==='image'||(u.pathname==='/fusaya-admin-app/comun.js'&&u.search==='?v=33'))&&cache){const hit=await cache.match(r);if(hit)return hit}
  try{
   const res=await fetch(r,{cache:'no-store'});
   if(tipoPublico(res)){if(cache)try{await cache.put(r,res.clone())}catch{}return res}
   const hit=cache&&await cache.match(r);return hit||res;
  }catch(err){const hit=cache&&await cache.match(r);if(hit)return hit;throw err}
 })());
});
