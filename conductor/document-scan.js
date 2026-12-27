'use strict';
(()=>{
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),cross=(a,b,c)=>(b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x);
function ordered(points){const c=points.reduce((o,p)=>({x:o.x+p.x/4,y:o.y+p.y/4}),{x:0,y:0});const p=[...points].sort((a,b)=>Math.atan2(a.y-c.y,a.x-c.x)-Math.atan2(b.y-c.y,b.x-c.x));let i=p.reduce((j,x,k)=>x.x+x.y<p[j].x+p[j].y?k:j,0);return p.slice(i).concat(p.slice(0,i))}
function area(p){return Math.abs(p.reduce((s,x,i)=>{const y=p[(i+1)%4];return s+x.x*y.y-y.x*x.y},0)/2)}
function valid(p,w,h){return p.length===4&&p.every(q=>Number.isFinite(q.x)&&Number.isFinite(q.y)&&q.x>=-.035*w&&q.y>=-.035*h&&q.x<=1.035*w&&q.y<=1.035*h)&&p.every((a,i)=>cross(a,p[(i+1)%4],p[(i+2)%4])>0)&&area(p)>w*h*.12&&p.every((a,i)=>dist(a,p[(i+1)%4])>Math.min(w,h)*.15)}
function detect(data,w,h){if(w<30||h<30)return null;const gray=new Float32Array(w*h),edges=new Uint8Array(w*h),mag=new Float32Array(w*h);for(let i=0;i<gray.length;i++)gray[i]=.299*data[i*4]+.587*data[i*4+1]+.114*data[i*4+2];let mean=0;for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x,gx=-gray[i-w-1]+gray[i-w+1]-2*gray[i-1]+2*gray[i+1]-gray[i+w-1]+gray[i+w+1],gy=-gray[i-w-1]-2*gray[i-w]-gray[i-w+1]+gray[i+w-1]+2*gray[i+w]+gray[i+w+1];const m=Math.hypot(gx,gy);mag[i]=m;mean+=m}const threshold=Math.max(42,Math.min(130,mean/(w*h)*2.5));const diag=Math.ceil(Math.hypot(w,h)),bins=60,span=2*diag+1,acc=new Uint16Array(bins*span),trig=Array.from({length:bins},(_,i)=>{const t=i*Math.PI/bins;return [Math.cos(t),Math.sin(t)]});
for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){const i=y*w+x;if(mag[i]<threshold)continue;edges[i]=1;const gx=-gray[i-w-1]+gray[i-w+1]-2*gray[i-1]+2*gray[i+1]-gray[i+w-1]+gray[i+w+1],gy=-gray[i-w-1]-2*gray[i-w]-gray[i-w+1]+gray[i+w-1]+2*gray[i+w]+gray[i+w+1];let k=Math.round(Math.atan2(gy,gx)*bins/Math.PI);for(let j=-3;j<=3;j++){const a=(k+j+bins*2)%bins,[c,s]=trig[a];acc[a*span+Math.round(x*c+y*s)+diag]++}}
const lines=[];for(let a=0;a<bins;a++)for(let r=2;r<span-2;r++){const v=acc[a*span+r];if(v<Math.max(12,Math.min(w,h)*.105))continue;if(v<acc[a*span+r-1]||v<acc[a*span+r+1])continue;lines.push({a,r:r-diag,v,c:trig[a][0],s:trig[a][1]})}lines.sort((a,b)=>b.v-a.v);const angle=(a,b)=>Math.min(Math.abs(a.a-b.a),bins-Math.abs(a.a-b.a));const top=[];for(const l of lines){if(top.some(k=>angle(l,k)<=2&&Math.abs(l.r-(Math.abs(l.a-k.a)>bins/2?-k.r:k.r))<7))continue;top.push(l);if(top.length>=22)break}
const pairs=[];for(let i=0;i<top.length;i++)for(let j=i+1;j<top.length;j++){const a=top[i],b=top[j];if(angle(a,b)>8)continue;const signed=Math.abs(a.a-b.a)>bins/2?-b.r:b.r;if(Math.abs(a.r-signed)<Math.min(w,h)*.20)continue;pairs.push([a,b])}const intersect=(a,b)=>{const d=a.c*b.s-b.c*a.s;if(Math.abs(d)<.25)return null;return{x:(a.r*b.s-b.r*a.s)/d,y:(a.c*b.r-b.c*a.r)/d}};function support(a,b){let hits=0;const n=Math.max(12,Math.ceil(dist(a,b)/4));for(let i=0;i<=n;i++){const x=Math.round(a.x+(b.x-a.x)*i/n),y=Math.round(a.y+(b.y-a.y)*i/n);let found=false;for(let dy=-2;dy<=2&&!found;dy++)for(let dx=-2;dx<=2;dx++){const xx=x+dx,yy=y+dy;if(xx>=0&&xx<w&&yy>=0&&yy<h&&edges[yy*w+xx]){found=true;break}}if(found)hits++}return hits/(n+1)}let best=null,score=0;for(let i=0;i<pairs.length;i++)for(let j=i+1;j<pairs.length;j++){const [a,b]=pairs[i],[c,d]=pairs[j];if(angle(a,c)<15||angle(a,d)<13||angle(b,c)<13||angle(b,d)<13)continue;const corners=[intersect(a,c),intersect(a,d),intersect(b,d),intersect(b,c)];if(corners.some(x=>!x))continue;const p=ordered(corners);if(!valid(p,w,h))continue;const coverage=p.map((x,k)=>support(x,p[(k+1)%4])),min=Math.min(...coverage),avg=coverage.reduce((s,x)=>s+x,0)/4,ratio=area(p)/(w*h);if(min<.36||avg<.58)continue;const q=.42*avg+.30*min+.28*Math.sqrt(ratio);if(q>score){best=p;score=q}}if(!best||score<.58)return null;return best.map(p=>({x:clamp(p.x/(w-1),0,1),y:clamp(p.y/(h-1),0,1)}))}
function detectSource(source){const sw=source.videoWidth||source.naturalWidth||source.width,sh=source.videoHeight||source.naturalHeight||source.height;if(!sw||!sh)return null;const k=Math.min(1,320/Math.max(sw,sh)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(sw*k));c.height=Math.max(1,Math.round(sh*k));const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(source,0,0,c.width,c.height);const d=ctx.getImageData(0,0,c.width,c.height);return detect(d.data,c.width,c.height)}
function project(p,u,v){const [a,b,c,d]=p,dx=b.x-c.x,dy=b.y-c.y,ex=d.x-c.x,ey=d.y-c.y,sx=a.x-b.x+c.x-d.x,sy=a.y-b.y+c.y-d.y,det=dx*ey-ex*dy;let g=0,h=0;if(Math.abs(det)>1e-9){g=(sx*ey-ex*sy)/det;h=(dx*sy-sx*dy)/det}const z=1+g*u+h*v;return{x:(a.x+(b.x-a.x+g*b.x)*u+(d.x-a.x+h*d.x)*v)/z,y:(a.y+(b.y-a.y+g*b.y)*u+(d.y-a.y+h*d.y)*v)/z}}
async function crop(img,points){const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height,scale=Math.min(1,2600/Math.max(iw,ih)),src=document.createElement('canvas');src.width=Math.round(iw*scale);src.height=Math.round(ih*scale);const ct=src.getContext('2d',{willReadFrequently:true});ct.drawImage(img,0,0,src.width,src.height);const data=ct.getImageData(0,0,src.width,src.height).data,p=points.map(q=>({x:q.x*(src.width-1),y:q.y*(src.height-1)})),w=Math.max(1,Math.round(Math.max(dist(p[0],p[1]),dist(p[3],p[2])))),h=Math.max(1,Math.round(Math.max(dist(p[0],p[3]),dist(p[1],p[2])))),k=Math.min(1,2200/Math.max(w,h)),out=document.createElement('canvas');out.width=Math.max(1,Math.round(w*k));out.height=Math.max(1,Math.round(h*k));const oc=out.getContext('2d'),im=oc.createImageData(out.width,out.height);for(let y=0;y<out.height;y++)for(let x=0;x<out.width;x++){const q=project(p,x/Math.max(1,out.width-1),y/Math.max(1,out.height-1)),xx=clamp(q.x,0,src.width-1),yy=clamp(q.y,0,src.height-1),x0=Math.floor(xx),y0=Math.floor(yy),x1=Math.min(x0+1,src.width-1),y1=Math.min(y0+1,src.height-1),ax=xx-x0,ay=yy-y0,i=(y*out.width+x)*4;for(let c=0;c<3;c++)im.data[i+c]=data[(y0*src.width+x0)*4+c]*(1-ax)*(1-ay)+data[(y0*src.width+x1)*4+c]*ax*(1-ay)+data[(y1*src.width+x0)*4+c]*(1-ax)*ay+data[(y1*src.width+x1)*4+c]*ax*ay;im.data[i+3]=255}oc.putImageData(im,0,0);const blob=await new Promise(r=>out.toBlob(r,'image/jpeg',.92));src.width=src.height=out.width=out.height=1;if(!blob)throw Error('No se pudo recortar el documento.');return new File([blob],'documento-escaneado.jpg',{type:'image/jpeg'})}
// Solo captura automáticamente si el contorno completo permanece quieto.
function makeStability(){
 let prev=null,count=0;
 return points=>{
  const usable=Array.isArray(points)&&points.length===4&&valid(points,1,1)&&area(points)>=.18&&area(points)<=.91&&points.every(p=>p.x>.014&&p.y>.014&&p.x<.986&&p.y<.986);
  if(!usable){prev=null;count=0;return {stable:false,count,usable:false}}
  const steady=prev&&points.every((p,i)=>dist(p,prev[i])<.025);
  count=steady?count+1:1;prev=points.map(p=>({...p}));
  return {stable:count>=3,count:Math.min(count,3),usable:true};
 }
}
// realce moderado: conserva tonos y detalles, no usa umbral destructivo.
function improvePixels(data,mode){
 if(mode==='color')return data;
 const hist=new Uint32Array(256);let count=0;
 for(let i=0;i<data.length;i+=4){const y=Math.round(.299*data[i]+.587*data[i+1]+.114*data[i+2]);hist[y]++;count++}
 let lo=0,hi=255,n=0;while(lo<255&&n+hist[lo]<count*.025){n+=hist[lo++]}
 n=0;while(hi>0&&n+hist[hi]<count*.025){n+=hist[hi--]}
 const range=hi-lo;if(range<65){lo=0;hi=255}
 for(let i=0;i<data.length;i+=4){const y=.299*data[i]+.587*data[i+1]+.114*data[i+2],level=clamp((y-lo)*255/Math.max(1,hi-lo),0,255),adj=.72*level+.28*y;
  if(mode==='gray')data[i]=data[i+1]=data[i+2]=adj;
  else{const add=adj-y;for(let c=0;c<3;c++)data[i+c]=clamp(data[i+c]+add,0,255)}
 }return data
}
function focusScanner(open){try{if(window.parent!==window)window.parent.enfocarEscaner?.(window,open)}catch{}}
const full=()=>[{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}];let current=null;
function cancel(owner){if(current&&(owner===undefined||owner===current.owner))current.close(null)}
function edit(file,owner){cancel();return new Promise(resolve=>{
 const url=URL.createObjectURL(file),overlay=document.createElement('div');overlay.className='fy-scan-modal';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label','Revisar escaneo');
 let closed=false,working=false,points=null,drag=-1,corrected=null,baseImage=null,filter='color',phase='crop';
 const make=(p,t,txt='',cls='')=>{const n=document.createElement(t);if(txt)n.textContent=txt;if(cls)n.className=cls;p.append(n);return n};
 const card=make(overlay,'div','','fy-scan-dialog'),title=make(card,'h2','Ajustar bordes'),msg=make(card,'p','Detectando bordes…','fy-scan-message');msg.setAttribute('role','status');
 const canvas=make(card,'canvas','','fy-scan-adjust');canvas.setAttribute('aria-label','Documento con cuatro esquinas ajustables');
 const filters=make(card,'div','','fy-scan-filters'),controls=make(card,'div','','fy-scan-controls');filters.hidden=true;
 const previousFocus=document.activeElement;
 function btn(p,label,fn,cls=''){const b=make(p,'button',label,cls);b.type='button';b.onclick=fn;return b}
 function close(value){if(closed)return;closed=true;overlay.remove();focusScanner(false);URL.revokeObjectURL(url);document.removeEventListener('keydown',key);if(current?.owner===owner)current=null;previousFocus?.focus?.();resolve(value)}
 current={owner,close};const key=e=>{if(e.key==='Escape')close(null)};document.addEventListener('keydown',key);
 const back=btn(controls,'Cancelar / repetir',()=>close(null));
 const auto=btn(controls,'Detectar bordes',()=>{if(!working&&img.complete)runDetection()});
 const reset=btn(controls,'Foto completa',()=>{points=full();draw();msg.textContent='Ajusta las esquinas si hace falta.'});
 const adjust=btn(controls,'Editar recorte',()=>{if(!working){phase='crop';corrected=null;baseImage=null;showCrop()}});
 const apply=btn(controls,'Continuar →',async()=>{
  if(!points||closed||working)return;
  working=true;apply.disabled=auto.disabled=reset.disabled=adjust.disabled=true;
  try{
   if(phase==='crop'){
    msg.textContent='Corrigiendo la perspectiva…';
    corrected=await crop(img,points);if(closed)return;
    const tmp=URL.createObjectURL(corrected);try{baseImage=await loadImage(tmp)}finally{URL.revokeObjectURL(tmp)}
    if(closed)return;phase='review';filter='color';showReview();
   }else{
    msg.textContent='Guardando página…';
    let output=corrected;
    if(filter!=='color'){const result=makeFilteredCanvas(baseImage,filter,2200);const blob=await new Promise(r=>result.toBlob(r,'image/jpeg',.93));result.width=result.height=1;if(!blob)throw Error('No se pudo guardar la imagen.');output=new File([blob],'documento-escaneado.jpg',{type:'image/jpeg'})}
    close(output);
   }
  }catch(e){if(!closed)msg.textContent=e.message||'No pudimos preparar el documento. Intenta otra vez.'}
  finally{working=false;if(!closed)sync()}
 },'gold');
 const choices=[['color','Color original'],['contrast','Mejorar contraste'],['gray','Escala de grises']].map(([value,label])=>{const b=btn(filters,label,()=>{if(working||phase!=='review')return;filter=value;drawReview()});b.dataset.filter=value;return b});
 function sync(){const reviewing=phase==='review';auto.hidden=reset.hidden=reviewing;adjust.hidden=!reviewing;filters.hidden=!reviewing;apply.textContent=reviewing?'Guardar página ✓':'Continuar →';apply.disabled=working||!points;auto.disabled=reset.disabled=adjust.disabled=working||!points;for(const b of choices)b.disabled=working}
 function loadImage(src){return new Promise((ok,fail)=>{const x=new Image();x.onload=()=>ok(x);x.onerror=()=>fail(Error('No se pudo abrir la vista previa.'));x.src=src})}
 function makeFilteredCanvas(source,mode,max){const w=source.naturalWidth,h=source.naturalHeight,k=Math.min(1,max/Math.max(w,h)),out=document.createElement('canvas');out.width=Math.max(1,Math.round(w*k));out.height=Math.max(1,Math.round(h*k));const ctx=out.getContext('2d',{willReadFrequently:true});ctx.drawImage(source,0,0,out.width,out.height);if(mode!=='color'){const pixels=ctx.getImageData(0,0,out.width,out.height);improvePixels(pixels.data,mode);ctx.putImageData(pixels,0,0)}return out}
 function drawReview(){if(!baseImage||closed)return;const out=makeFilteredCanvas(baseImage,filter,1000);canvas.width=out.width;canvas.height=out.height;canvas.getContext('2d').drawImage(out,0,0);out.width=out.height=1;for(const b of choices)b.setAttribute('aria-pressed',String(b.dataset.filter===filter));msg.textContent='Verifica que nombres, números, fechas y sellos sean legibles. Elige el filtro y guarda.'}
 function showReview(){title.textContent='Revisar documento';canvas.setAttribute('aria-label','Vista previa del documento corregido');sync();drawReview()}
 function showCrop(){title.textContent='Ajustar bordes';canvas.setAttribute('aria-label','Documento con cuatro esquinas ajustables');const k=Math.min(1,950/Math.max(img.naturalWidth,img.naturalHeight));canvas.width=Math.round(img.naturalWidth*k);canvas.height=Math.round(img.naturalHeight*k);draw();sync();msg.textContent='Arrastra los cuatro puntos hasta las esquinas. No cortes ningún dato.'}
 function draw(){if(!points||closed||phase!=='crop')return;const c=canvas.getContext('2d');c.clearRect(0,0,canvas.width,canvas.height);c.drawImage(img,0,0,canvas.width,canvas.height);c.fillStyle='#0008';c.beginPath();c.rect(0,0,canvas.width,canvas.height);points.forEach((p,i)=>i?c.lineTo(p.x*canvas.width,p.y*canvas.height):c.moveTo(p.x*canvas.width,p.y*canvas.height));c.closePath();c.fill('evenodd');c.strokeStyle='#f4d264';c.lineWidth=Math.max(2,canvas.width/250);c.beginPath();points.forEach((p,i)=>i?c.lineTo(p.x*canvas.width,p.y*canvas.height):c.moveTo(p.x*canvas.width,p.y*canvas.height));c.closePath();c.stroke();for(const p of points){c.beginPath();c.arc(p.x*canvas.width,p.y*canvas.height,Math.max(8,canvas.width/62),0,Math.PI*2);c.fillStyle='#f5d36b';c.fill();c.strokeStyle='#173451';c.stroke()}}
 function runDetection(){let detected=null;try{detected=detectSource(img)}catch{}points=detected||full();draw();msg.textContent=detected?'Bordes detectados. Verifica las cuatro esquinas y pulsa Continuar.':'Ajusta los cuatro puntos hasta los bordes del documento. No cortes información.'}
 function coord(e){const r=canvas.getBoundingClientRect();return{x:clamp((e.clientX-r.left)/r.width,0,1),y:clamp((e.clientY-r.top)/r.height,0,1)}}
 canvas.onpointerdown=e=>{if(!points||working||phase!=='crop')return;e.preventDefault();const p=coord(e);drag=points.reduce((j,q,i)=>dist(q,p)<dist(points[j],p)?i:j,0);canvas.setPointerCapture?.(e.pointerId)};
 canvas.onpointermove=e=>{if(drag<0||!points||working||phase!=='crop')return;const p=points.map(q=>({...q}));p[drag]=coord(e);if(valid(p,1,1)){points=p;draw()}};
 canvas.onpointerup=canvas.onpointercancel=()=>{drag=-1};
 document.body.append(overlay);focusScanner(true);back.focus();sync();
 const img=new Image();img.onload=()=>{if(closed)return;try{showCrop();runDetection();sync()}catch{msg.textContent='No se pudo preparar la imagen. Vuelve a tomarla o sube un PDF.'}};img.onerror=()=>{msg.textContent='No se pudo abrir la foto. Elige JPG o PNG.'};img.src=url;
})}
const live=new WeakMap();
function stopLive(video){const x=live.get(video);if(x){clearInterval(x.timer);x.overlay.remove();live.delete(video)}}
function startLive(video,onState){
 stopLive(video);const overlay=document.createElement('canvas');overlay.className='fy-scan-live-outline';overlay.setAttribute('aria-hidden','true');video.classList.add('fy-scan-video');let parent=video.parentElement;
 if(!parent.classList.contains('fy-scan-video-wrap')){const box=document.createElement('div');box.className='fy-scan-video-wrap';parent.insertBefore(box,video);box.append(video);parent=box}parent.append(overlay);
 const track=video.srcObject?.getVideoTracks?.()[0];try{const capabilities=track?.getCapabilities?.();if(capabilities?.focusMode?.includes('continuous'))track.applyConstraints({advanced:[{focusMode:'continuous'}]}).catch(()=>{})}catch{}
 const stability=makeStability();
 function tick(){
  if(!video.srcObject||!video.videoWidth){if(!video.srcObject)stopLive(video);return}
  const w=video.videoWidth,h=video.videoHeight;overlay.width=Math.round(320*w/Math.max(w,h));overlay.height=Math.round(320*h/Math.max(w,h));
  const cw=video.clientWidth,ch=video.clientHeight;if(cw&&ch){const k=Math.min(cw/w,ch/h);overlay.style.width=w*k+'px';overlay.style.height=h*k+'px';overlay.style.inset='auto';overlay.style.left='50%';overlay.style.top='50%';overlay.style.transform='translate(-50%,-50%)'}
  const c=overlay.getContext('2d');let p;try{p=detectSource(video)}catch{}
  const state=stability(p);const found=!!p;
  c.strokeStyle=state.stable?'#63ffa1':found?'#f8d76f':'#f5d36b';c.lineWidth=state.stable?4:2.5;
  if(!p){p=[{x:.08,y:.08},{x:.92,y:.08},{x:.92,y:.92},{x:.08,y:.92}];c.setLineDash([8,6])}
  c.beginPath();p.forEach((q,i)=>i?c.lineTo(q.x*overlay.width,q.y*overlay.height):c.moveTo(q.x*overlay.width,q.y*overlay.height));c.closePath();if(found){c.fillStyle=state.stable?'#51f49620':'#f8d76f12';c.fill()}c.stroke();
  onState?.(found,state);
 }
 const timer=setInterval(tick,500);live.set(video,{timer,overlay});tick()
}
window.FYDocumentScan={edit,cancel,startLive,stopLive,detect,project,focusScanner,makeStability,improvePixels};window.addEventListener('pagehide',()=>cancel());
})();
