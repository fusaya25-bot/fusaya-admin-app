const $=id=>document.getElementById(id);
// La sesión y los datos de los formularios nunca se borran al actualizar.
// La actualización se busca al iniciar y al regresar a la app; no se recarga durante una tarea.
if('serviceWorker'in navigator){
 let fyRegistro=null,fyUltimaRevision=0;
 const fyComprobar=()=>{if(!fyRegistro||document.visibilityState==='hidden'||Date.now()-fyUltimaRevision<10000)return;fyUltimaRevision=Date.now();fyRegistro.update().catch(()=>{})};
 navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{fyRegistro=reg;fyComprobar()}).catch(()=>{});
 window.addEventListener('pageshow',fyComprobar);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')fyComprobar()});
 window.addEventListener('online',fyComprobar);
}
// Instalar en Android, iPhone y navegadores compatibles.
let promptInstall;
const installButton=$('install');
if(installButton){
 const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
 const ios=/iPad|iPhone|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const android=/Android/i.test(navigator.userAgent);
 const dialog=document.createElement('dialog');dialog.className='fy-install-dialog';dialog.setAttribute('aria-labelledby','fyInstallTitle');
 const title=document.createElement('h2');title.id='fyInstallTitle';title.textContent='Instala FUSAYA';
 const hint=document.createElement('p');const steps=document.createElement('ol');const close=document.createElement('button');close.type='button';close.className='gold';close.textContent='Entendido';
 dialog.append(title,hint,steps,close);document.body.append(dialog);
 function update(){installButton.hidden=standalone();installButton.textContent='＋ Instalar app';}
 function guide(){
  steps.replaceChildren();
  const list=ios?['Abre esta página en Safari. Si llegaste desde WhatsApp, usa Abrir en Safari.','Pulsa Compartir (el cuadro con la flecha hacia arriba).','Elige Añadir a pantalla de inicio. Si aparece Abrir como app web, actívalo.','Pulsa Añadir y abre FUSAYA desde su icono.']:android?['Abre esta página en Google Chrome, no dentro de WhatsApp.','Pulsa los tres puntos del navegador.','Elige Instalar aplicación o Añadir a pantalla de inicio.','Confirma y abre FUSAYA desde el icono.']:['Abre el menú de Chrome o Edge.','Busca Instalar aplicación o Aplicaciones → Instalar este sitio como aplicación.','Confirma para abrir FUSAYA desde su icono.'];
  hint.textContent=ios?'iPhone / iPad · instalación desde Safari':android?'Android · instalación desde Chrome':'Instalación desde el navegador';
  for(const instruction of list){const li=document.createElement('li');li.textContent=instruction;steps.append(li)}
  if(!dialog.open)dialog.showModal();
 }
 close.onclick=()=>dialog.close();
 addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptInstall=e;update()});
 addEventListener('appinstalled',()=>{promptInstall=null;installButton.hidden=true;if(dialog.open)dialog.close()});
 installButton.onclick=async()=>{if(standalone())return;if(!promptInstall){guide();return}const p=promptInstall;promptInstall=null;try{await p.prompt();const result=await p.userChoice;if(result?.outcome!=='accepted')guide()}catch{guide()}update()};
 matchMedia('(display-mode: standalone)').addEventListener?.('change',update);update();
}
function tag(parent,type,text){const e=document.createElement(type);e.textContent=text;parent.append(e);return e}
function btn(parent,label,fn){const b=tag(parent,'button',label);b.type='button';b.onclick=()=>act(b,fn);return b}
async function act(b,fn){if(b.disabled)return;b.disabled=true;$('status').textContent='Procesando…';try{const msg=await fn();$('status').textContent=typeof msg==='string'?msg:''}catch(e){$('status').textContent=e.message}finally{b.disabled=false}}
const formatoCOP=new Intl.NumberFormat('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:0});
const cop=n=>formatoCOP.format(Number(n));
// Consulta de solo lectura del mismo catálogo público. Nunca usa credenciales privadas.
(()=>{const URL='https://rpcaurkrkmsreiiwpiwi.supabase.co/functions/v1/fusaya-app/tarifas',KEY='fusaya-public-catalog-v1';let cache=null,stamp=0,pending=null,warning='';const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();async function load(){if(cache&&Date.now()-stamp<60000)return cache;if(pending)return pending;pending=(async()=>{let rows;try{const r=await fetch(URL,{cache:'no-store',credentials:'omit',signal:typeof AbortSignal.timeout==='function'?AbortSignal.timeout(15000):undefined});if(!r.ok)throw Error();rows=await r.json();if(!Array.isArray(rows)||!rows.length)throw Error();warning='';try{localStorage.setItem(KEY,JSON.stringify(rows))}catch{}}catch{warning='Sin actualización. Confirma el precio antes de cotizar.';try{rows=JSON.parse(localStorage.getItem(KEY))}catch{}if(!Array.isArray(rows)||!rows.length){const r=await fetch('https://fusayatarifas.github.io/tarifas/lugares.json',{credentials:'omit'});if(!r.ok)throw Error();rows=await r.json()}}stamp=Date.now();return cache=rows.filter(r=>r.lugar&&Number(r.precio)>0)})();try{return await pending}finally{pending=null}}function make(parent,t,text,cl){const e=document.createElement(t);if(text)e.textContent=text;if(cl)e.className=cl;parent.append(e);return e}function control(parent,label,action,cl='tariff-silver'){const b=make(parent,'button',label,cl);b.type='button';b.onclick=action;return b}window.precargarPrecios=()=>load().catch(()=>{});window.consultaTarifas=function(page){window.precargarPrecios();page.replaceChildren();const box=make(page,'section','','quick-tariff');make(box,'h2','Consultar tarifas oficiales');make(box,'p','Encuentra el precio antes de confirmar el servicio. Selecciona un resultado para copiarlo.');const lbl=make(box,'label','Destino, barrio o vereda');const input=make(lbl,'input');input.type='search';input.placeholder='Ej. Centro, Pasca, Chinauta';input.autocomplete='off';input.enterKeyHint='search';const chips=make(box,'div','','tariff-suggestions');for(const d of ['Centro','Chinauta','Pasca','Tibacuy'])control(chips,d,()=>{input.value=d;run()});const state=make(box,'p','Escribe un destino para consultar.','tariff-status');state.setAttribute('role','status');const list=make(box,'div');const more=control(box,'Ver más resultados',()=>{limit+=12;render()});more.hidden=true;const card=make(box,'div','','tariff-choice');card.hidden=true;let seq=0,items=[],limit=12,timer;function render(){card.hidden=true;list.hidden=false;list.replaceChildren();more.hidden=items.length<=limit;more.textContent='Ver más resultados ('+Math.max(0,items.length-limit)+')';state.textContent=(items.length?items.length+' coincidencias.':'No encontramos el destino. Consulta con administración.')+' '+warning;for(const r of items.slice(0,limit)){const b=control(list,'',()=>choose(r),'tariff-result');const n=make(b,'span',r.lugar);make(n,'small',[r.tipo,r.municipio,r.zona].filter(Boolean).join(' · '));make(b,'b',cop(r.precio)+' ›')}}function choose(r){list.hidden=true;more.hidden=true;card.hidden=false;card.replaceChildren();make(card,'h3',r.lugar);make(card,'p',[r.tipo,r.municipio,r.zona].filter(Boolean).join(' · '));make(card,'div',cop(r.precio),'tariff-price');const note=make(card,'p','','tariff-copy-note');control(card,'Copiar tarifa',async()=>{try{await navigator.clipboard.writeText('FUSAYA · '+r.lugar+': '+cop(r.precio)+' COP. https://fusaya.com.co/');note.textContent='Tarifa copiada.'}catch{note.textContent='Copia el precio manualmente.'}},'gold');control(card,'← Ver otros resultados',render);state.textContent='Tarifa seleccionada. '+warning;input.blur();card.scrollIntoView({block:'nearest'})}async function run(){const id=++seq,q=norm(input.value);card.hidden=true;list.replaceChildren();list.hidden=false;more.hidden=true;limit=12;if(!q){state.textContent='Escribe un destino para consultar.';return}state.textContent='Consultando catálogo…';try{const rows=await load();if(id!==seq)return;items=rows.filter(r=>q.split(' ').every(t=>norm([r.lugar,r.tipo,r.municipio,r.zona].join(' ')).includes(t))).sort((a,b)=>(norm(a.lugar)===q?0:norm(a.lugar).startsWith(q)?1:2)-(norm(b.lugar)===q?0:norm(b.lugar).startsWith(q)?1:2)||a.lugar.localeCompare(b.lugar,'es'));render()}catch{if(id===seq)state.textContent='No pudimos cargar el catálogo. Comprueba tu conexión.'}}input.addEventListener('input',()=>{clearTimeout(timer);seq++;timer=setTimeout(run,65)});input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!list.hidden&&list.firstElementChild){e.preventDefault();list.firstElementChild.click()}});const rules=make(box,'details');make(rules,'summary','Recargos oficiales');make(rules,'p','Todo recargo requiere aprobación previa de administración. Mandado $8.500 · Gran dimensión, más de 50 kg o pasteles $4.000 · Delicados $3.000 · Lluvia $1.000 · Espera $1.000/10 min · Nocturno (11 p. m.–4 a. m.) $1.000 · Parqueadero según costo.');make(rules,'p','Recuerda entregar la tarjeta de fidelización al finalizar el servicio.');const a=make(box,'a','Web oficial · Tarifas y términos','gold');a.href='https://fusaya.com.co/#tarifas';a.target='_blank';a.rel='noopener';};})();

window.atajoTarifas=function(nav){
 const b=document.createElement('button');b.type='button';b.className='fy-tarifa';b.textContent='Tarifas';b.setAttribute('aria-label','Consultar tarifas sin salir de esta pantalla');
 const d=document.createElement('dialog');d.className='fy-visor';d.setAttribute('aria-label','Consulta rápida de tarifas');
 const close=document.createElement('button');close.type='button';close.textContent='Cerrar ×';close.className='fy-volver';close.onclick=()=>d.close();
 const content=document.createElement('div');d.append(close,content);document.body.append(d);
 b.onclick=()=>{window.consultaTarifas(content);d.showModal();d.scrollTop=0;content.querySelector('input').focus({preventScroll:true})};d.onclose=()=>{content.replaceChildren();b.focus({preventScroll:true})};
 nav.append(b);const style=document.createElement('style');style.textContent=`
 #home #tabs[data-screen="task"] button.fy-tarifa:not([data-tab]),#private[data-screen="task"] #menu button.fy-tarifa{display:inline-flex!important;order:5;align-items:center;justify-content:center;flex:0 0 auto;min-width:0;margin-left:auto;min-height:42px;padding:8px 12px;font:700 14px system-ui;color:#112943;background:linear-gradient(#fff,#cad9e7);border:1px solid #9cabbd;border-radius:13px;box-shadow:0 3px #73869b}
 #home #tabs[data-screen="task"][data-fare="1"] button.fy-tarifa:not([data-tab]),#private[data-section="Consultar tarifas"] #menu button.fy-tarifa{display:none!important}
 .fy-visor{background:#f1f5fa;color:#102944;border:1px solid #c3d0de;border-radius:22px;padding:12px;width:min(92vw,540px);max-height:85dvh;box-sizing:border-box;overscroll-behavior:contain}
 .fy-visor::backdrop{background:#05152bc9}.fy-visor .fy-volver{display:block;margin:0 0 10px auto;position:sticky;top:0;z-index:1;background:#102944;color:white;border-radius:12px;padding:12px 18px}
 .fy-visor input{font-size:16px;width:100%;box-sizing:border-box}.fy-visor button:active,.fy-tarifa:active{transform:translateY(2px)}
 #home #moduleTitle,#private #pilotTaskTitle{min-width:0;overflow-wrap:anywhere}
 `;document.head.append(style);
};