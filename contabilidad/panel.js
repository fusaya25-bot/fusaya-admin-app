let session='',state;
const el=id=>document.getElementById(id);
const money=n=>new Intl.NumberFormat('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:0}).format(n);
async function run(task){try{el('msg').textContent='Cargando…';await task();el('msg').textContent='';}catch(e){el('msg').textContent=e.message;}}
let sequence=0;
async function refresh(){
 const id=++sequence;
 const next=window.inicioAdministracion||await request('init',{},session);delete window.inicioAdministracion;
 if(id!==sequence)return;
 state=next;
 if(state.canjesPrevios)accesoTarjetas();
 const select=el('pilots'),prev=select.value;
 const visible=state.pilotos.slice();
 visible.sort((a,b)=>a.CODIGO.localeCompare(b.CODIGO,'es',{numeric:true}));
 select.replaceChildren(new Option(visible.length?'Selecciona un piloto':'Sin pilotos registrados',''),...visible.map(p=>new Option(p.CODIGO+' · '+statusLabel(p),p.CODIGO)));
 select.value=visible.some(p=>p.CODIGO===prev)?prev:'';
 if(el('totalPilotos'))renderRoster(visible);
 el('panel').hidden=false;render();mostrarCortes();refreshLedger();if(el("weekBox"))weeklyView();if(el("financeSummary"))financeRefresh();
}
function operacionActiva(){return !!state&&(!state.inicioOperativo||state.hoy>=state.inicioOperativo)}
const statusNames={ACTIVO:'🟢 Activo',EN_MORA:'🟡 En mora',INACTIVO:'🔴 Inactivo',REINGRESO_PENDIENTE:'🟠 Reingreso pendiente',REACTIVADO:'🟢 Reactivado',ARCHIVADO:'⚪ Archivado'};
function statusKey(p){return p?.ESTADO_OPERATIVO||(p?.ESTADO==='ACTIVO'?'ACTIVO':'ARCHIVADO')}
function statusLabel(p){return statusNames[statusKey(p)]||'Sin estado'}
function canRide(p){return p?.PUEDE_RODAR===true||(!p?.ESTADO_OPERATIVO&&p?.ESTADO==='ACTIVO')}
function selectedPilot(){return state?.pilotos.find(p=>p.CODIGO===el('pilots').value)}
function canCharge(){const p=selectedPilot(),k=el('concept').value;return operacionActiva()&&!!p&&!!k&&(k==='REINGRESO'?p.PUEDE_REINGRESAR===true:canRide(p))}
function renderRoster(visible=state.pilotos.slice().sort((a,b)=>a.CODIGO.localeCompare(b.CODIGO,'es',{numeric:true}))){
 const counts=Object.fromEntries(Object.keys(statusNames).map(k=>[k,visible.filter(p=>statusKey(p)===k).length]));
 el('totalPilotos').textContent=visible.length+' registrados · '+visible.filter(canRide).length+' habilitados para rodar';
 const stats=el('pilotStats');if(stats)stats.replaceChildren(...Object.entries(statusNames).map(([k,label])=>{const b=document.createElement('button');b.type='button';b.className='status-filter';b.textContent=label+' · '+counts[k];b.onclick=()=>{el('pilotStatusFilter').value=k;el('pilotRoster').open=true;draw()};return b}));
 function draw(){const list=el('pilotRosterList'),filter=el('pilotStatusFilter').value,q=el('pilotSearch').value.toLocaleLowerCase('es').trim();const rows=visible.filter(p=>(!filter||statusKey(p)===filter)&&(!q||(p.CODIGO+' '+p.ALIAS).toLocaleLowerCase('es').includes(q)));list.replaceChildren();if(!rows.length)put(list,'p','No hay pilotos con ese filtro.');for(const p of rows){const row=put(list,'div','');row.className='roster-row';const main=put(row,'div','');put(main,'strong',p.CODIGO+' · '+p.ALIAS);put(main,'small',statusLabel(p)+(Number(p.DEUDA_RODAMIENTOS)>0?' · Saldo de rodamiento '+money(p.DEUDA_RODAMIENTOS):''));const open=put(row,'button','Ver ficha');open.type='button';open.onclick=()=>{el('pilots').value=p.CODIGO;toggleAmount(true);render();if(el('financeSummary'))finNavigate('pilot');el('pilotState').scrollIntoView({block:'center'});};}}
 el('pilotStatusFilter').onchange=draw;el('pilotSearch').oninput=draw;draw();
}
function pilotStateUI(p){const box=el('pilotState');box.replaceChildren();if(!p){put(box,'p','Selecciona un piloto para consultar su estado.');return;}
 put(box,'strong',statusLabel(p));put(box,'p','Saldo pendiente de rodamiento: '+money(Number(p.DEUDA_RODAMIENTOS)||0));
 if(statusKey(p)==='EN_MORA')put(box,'p','El piloto está en mora, pero sigue habilitado hasta que un administrador lo suspenda.');
 if(['INACTIVO','REINGRESO_PENDIENTE'].includes(statusKey(p))){put(box,'small','Suspensión: '+p.MOTIVO_SUSPENSION+' · '+fechaCO(p.FECHA_SUSPENSION));put(box,'p',statusKey(p)==='INACTIVO'?'Crea un cobro de reingreso. El piloto seguirá inactivo hasta confirmar su pago.':'Reingreso creado. El piloto volverá a estar habilitado únicamente cuando confirmes su pago.');}
 if(statusKey(p)==='ARCHIVADO')put(box,'p','Ficha archivada en Pilotos y Documentos. No se puede generar un cobro.');
 if(p.ESTADO_OPERATIVO&&canRide(p)){const suspend=button('Suspender piloto',async()=>{const motivo=prompt('Motivo de suspensión de '+p.CODIGO+':','Rodamiento pendiente');if(motivo===null||!motivo.trim())return;if(!confirm('¿Suspender a '+p.CODIGO+'? No recibirá nuevos rodamientos y necesitará un reingreso confirmado para volver a estar habilitado. Los documentos y el historial se conservarán.'))return;await save26('suspender',{codigo:p.CODIGO,previous:p.ID_SUSPENSION||'',motivo:motivo.trim()})});suspend.className='minor';box.append(suspend);}
}
function enter(response){session=response.credential;run(refresh);}
function button(label,fn){const b=document.createElement('button');b.textContent=label;b.onclick=()=>run(fn);return b;}
const labels={INSCRIPCION:'Inscripción',REINGRESO:'Reingreso',RODAMIENTO:'Rodamiento semanal',SANCION_LEVE:'Sanción leve',SANCION_GRAVE:'Sanción grave'};
function price(k){return Number(state.rates?.[k.startsWith('SANCION_')?k:'RODAMIENTO'])}
function fechaCO(valor){
 const s=String(valor||'').trim(),m=s.match(/^'?(\d{4}-\d\d-\d\d)(?:[ T](\d\d:\d\d(?::\d\d)?))?$/);
 if(!m)return s||'Sin fecha';
 const d=new Date(m[1]+'T12:00:00Z');
 if(isNaN(d)||d.toISOString().slice(0,10)!==m[1])return 'Revisar fecha';
 return d.toLocaleDateString('es-CO',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'America/Bogota'})+(m[2]?' · '+m[2]:'');
}
function lunesFidelidad(code){
 const d=new Date(state.week+'T12:00:00Z');
 if(state.hoy!==state.week||state.cargos.some(c=>c.CODIGO_PILOTO===code&&c.PERIODO_LUNES===state.hoy&&c.ESTADO!=='ANULADO'&&['RODAMIENTO','INSCRIPCION','REINGRESO'].includes(c.CONCEPTO)))d.setUTCDate(d.getUTCDate()+7);
 for(let i=0;i<60;i++){
  const l=d.toISOString().slice(0,10);
  if(l>=state.inicioOperativo&&!state.cortes.some(c=>c.LUNES_CIERRE>=l))return l;
  d.setUTCDate(d.getUTCDate()+7);
 }
 throw Error('Actualiza la fecha de corte.');
}
function reservas(code){return state.tarjetas.filter(t=>t.CODIGO_PILOTO===code&&t.ESTADO==='RESERVADO')}
function rebaja(code,lunes){return 5000*Math.min(Math.floor(price('RODAMIENTO')/5000),reservas(code).filter(t=>t.PERIODO_LUNES<=lunes).length)}
function accesoTarjetas(){
 let box=el('quickCards');
 if(!box){
  box=document.createElement('section');box.id='quickCards';
  box.innerHTML='<button type="button" id="openCards" aria-controls="quickForm" aria-expanded="false" style="background:#f3ce66;color:#102a4c;font-weight:700">Registrar descuento por fidelización</button><div id="quickForm" hidden><p>Un servicio validado por WhatsApp descuenta $5.000 del rodamiento.</p><label>Piloto del servicio <select id="quickPilot"></select></label><p id="quickInfo" aria-live="polite"></p><button type="button" id="quickSave" disabled>Confirmar descuento de $5.000</button></div><output role="status" id="quickResult"></output>';
  if(el('financeSummary'))el('financeSummary').after(box);else el('panel').prepend(box);
  el('openCards').onclick=()=>abrirTarjetas('',el('quickForm').hidden);
  el('quickPilot').onchange=()=>{el('quickResult').textContent='';resumenRapido()};
  el('quickSave').onclick=guardarRapido;
 }
 const select=el('quickPilot'),prev=select.value,eligible=state.pilotos.filter(canRide).sort((a,b)=>a.CODIGO.localeCompare(b.CODIGO,'es',{numeric:true}));
 select.replaceChildren(new Option('Selecciona el piloto',''),...eligible.map(p=>new Option(p.CODIGO+' · '+(p.ALIAS||'Piloto'),p.CODIGO)));
 select.value=eligible.some(p=>p.CODIGO===prev)?prev:'';
 resumenRapido();
}
function abrirTarjetas(code,open=true){
 if(open&&el('financeSummary'))finNavigate('loyalty');
 if(el('quickPilot').disabled)return;
 el('quickForm').hidden=!open;
 el('openCards').setAttribute('aria-expanded',String(open));
 el('quickPilot').value=code;el('quickResult').textContent='';
 resumenRapido();
 if(open){el('quickCards').scrollIntoView({block:'start'});el('quickPilot').focus({preventScroll:true})}
}
function resumenRapido(){
 const code=el('quickPilot').value;
 el('quickSave').disabled=!code||el('quickPilot').disabled;
 el('quickInfo').textContent=code?'Para '+code+' a partir del '+fechaCO(lunesFidelidad(code))+' · Pagos pendientes de aplicar: '+reservas(code).length:'';
}
async function guardarRapido(){
 const select=el('quickPilot'),code=select.value,b=el('quickSave'),out=el('quickResult');
 if(!code||saving||b.disabled||select.disabled)return;
 const lunes=lunesFidelidad(code),previos=reservas(code).map(t=>t.ID_CREDITO);
 b.disabled=select.disabled=true;out.textContent='Guardando…';
 let registrado=false;
 try{
  await save26('reservarCanje',{codigo:code,id:'tc'+crypto.randomUUID(),lunes,verificado:true,previos},()=>{registrado=true});
  out.textContent=code+' · Pago registrado. Descuento de $5.000 a partir del '+fechaCO(lunes)+'.';
 }catch(e){out.textContent=(registrado?'Pago guardado. ':'')+'Actualiza y revisa la ficha antes de repetir.'}
 finally{select.disabled=false;select.value='';resumenRapido()}
}
function fichaCanjes(box,code){
 const lista=reservas(code);
 box.append(button('Registrar pago con tarjetas',()=>abrirTarjetas(code)));
 put(box,'p','Descuentos reservados: '+lista.length+' · '+money(lista.length*5000));
 for(const t of lista){
  const a=put(box,'article','Reservado para el '+fechaCO(t.PERIODO_LUNES)+' · '+detalleCanje(t));
  a.append(button('Anular canje pendiente',async()=>{if(confirm('¿Anular el descuento de '+code+' por '+money(t.VALOR)+'? '+t.REFERENCIA))await save26('reservarCanje',{id:'tc'+crypto.randomUUID(),codigo:code,anular:t.ID_CREDITO})}));
 }
}
function tarjetasCorte(lunes){
 return (state.tarjetas||[]).filter(t=>!['RESERVADO','ANULADO'].includes(t.ESTADO)&&t.PERIODO_LUNES&&t.PERIODO_LUNES<=lunes&&!state.cortes.some(c=>c.LUNES_CIERRE>=t.PERIODO_LUNES))
}
function detalleCanje(t){
 return (t.ESTADO==='REVERSO'?'Corrección':'Canje')+' · '+t.CODIGO_PILOTO+' · '+Math.abs(t.SERVICIOS)+' × '+money(t.UNITARIO)+' · '+money(t.VALOR)+' · '+fechaCO(t.FECHA_HORA)+' · '+t.REGISTRADO_POR+(t.REFERENCIA?' · '+t.REFERENCIA:'')
}
function elegible(c){
 return c.CONCEPTO==='RODAMIENTO'&&['ABIERTO','CUBIERTO_TARJETAS'].includes(c.ESTADO)&&!state.cortes.some(x=>x.LUNES_CIERRE>=c.PERIODO_LUNES)&&!state.pagos.some(x=>x.ID_CARGO===c.ID_CARGO&&['PENDIENTE','CONFIRMADO'].includes(x.ESTADO))
}
function canjesUI(records,code){
 const box=el('cards');if(!box)return;
 const prev=el('chooseWeek')?.value;box.replaceChildren();
 put(box,'h3','Tarjetas de fidelización');
 if(!code)return put(box,'p','Selecciona arriba al piloto que realizó el servicio.');
 if(state.canjesPrevios)fichaCanjes(box,code);
 const open=records.filter(elegible).sort((a,b)=>b.PERIODO_LUNES.localeCompare(a.PERIODO_LUNES));
 if(!open.length)return;
 const ajustes=put(box,'details','');
 put(ajustes,'summary','Corregir un descuento en un cobro abierto');
 const label=put(ajustes,'label','Rodamiento de '+code+' · lunes del periodo');
 const select=put(label,'select','');select.id='chooseWeek';
 for(const c of open)select.add(new Option(fechaCO(c.PERIODO_LUNES)+' · Saldo '+money(c.SALDO),c.ID_CARGO));
 if(open.some(c=>c.ID_CARGO===prev))select.value=prev;
 const area=put(ajustes,'div','');
 function draw(){
  area.replaceChildren();const c=open.find(x=>x.ID_CARGO===select.value),saldo=Number(c.SALDO);
  const events=state.tarjetas.filter(t=>t.APLICADO_A_CARGO===c.ID_CARGO),last=events.at(-1);
  const data={codigo:code,cargo:c.ID_CARGO,lunes:c.PERIODO_LUNES,saldo,previous:last?.ID_CREDITO||''};
  put(area,'p','Rodamiento '+money(c.VALOR)+' · Descuento acumulado '+money(c.CREDITO_TARJETA)+' · Saldo '+money(saldo));
  if(saldo>0){
   const f=put(area,'form','');
   f.innerHTML='<label>Servicios verificados (10 tarjetas por servicio)<input name="cantidad" type="number" inputmode="numeric" min="1" step="1" value="1" required></label><p><strong>Descuento fijo por servicio: $5.000 COP</strong></p><label>Referencia (opcional)<input name="referencia" maxlength="90" placeholder="Motivo de la corrección"></label><output aria-live="polite"></output><label><input type="checkbox" required name="verificado"> Validé la foto por WhatsApp y comprobé que no esté pendiente</label><button>Registrar descuento</button>';
   const btn=f.querySelector('button'),out=f.querySelector('output');
   const calc=()=>{
    const cantidad=Number(f.elements.cantidad.value),unitario=5000,total=cantidad*unitario;
    const valid=[cantidad,unitario,total].every(v=>Number.isSafeInteger(v)&&v>0);
    btn.disabled=!valid||total>saldo||!f.elements.verificado.checked;
    out.textContent=!valid?'Escribe una cantidad válida de servicios.':total>saldo?'El descuento supera el saldo. Revisa la cantidad de servicios.':cantidad*10+' tarjetas · Descuento '+money(total)+' · Saldo final '+money(saldo-total);
    return {cantidad,unitario,total}
   };
   f.oninput=calc;calc();
   f.onsubmit=e=>{
    e.preventDefault();const {cantidad,unitario,total}=calc();
    if(btn.disabled||saving||!confirm(code+' · Semana del '+fechaCO(data.lunes)+'\n¿Descontar '+money(total)+' por '+cantidad+' servicio(s)?\nSaldo a pagar '+money(saldo-total)))return;
    btn.disabled=true;
    run(()=>save26('tarjeta',{...data,id:'tc'+crypto.randomUUID(),cantidad,unitario,referencia:f.elements.referencia.value,verificado:true})).finally(()=>{if(btn.isConnected)calc()})
   };
  }else put(area,'strong','Rodamiento cubierto con tarjetas. No queda saldo por cobrar.');
  if(last?.ESTADO==='APLICADO'){
   const undo=button('Anular último descuento de '+money(last.VALOR),async()=>{
    if(confirm('¿Revertir el último descuento de '+code+' del '+fechaCO(data.lunes)+' por '+money(last.VALOR)+'?'))await save26('tarjeta',{...data,anular:true,id:'tc'+crypto.randomUUID()})
   });undo.className='minor';area.append(undo)
  }
 }
 select.onchange=draw;draw()
}
function render(){
 const p=selectedPilot(),last=el('concept').value,concepts=p?.PUEDE_REINGRESAR?['REINGRESO']:canRide(p)?['RODAMIENTO','INSCRIPCION','SANCION_LEVE','SANCION_GRAVE']:[];
 const abiertos=state.cargos.filter(c=>c.CODIGO_PILOTO===p?.CODIGO&&c.ESTADO==='ABIERTO');
 if((p?.EXENTO||abiertos.some(c=>c.CONCEPTO==='INSCRIPCION'))&&concepts.includes('INSCRIPCION'))concepts.splice(concepts.indexOf('INSCRIPCION'),1);
 if(abiertos.some(c=>c.CONCEPTO==='REINGRESO')&&concepts.includes('REINGRESO'))concepts.splice(concepts.indexOf('REINGRESO'),1);
 if(p?.LISTO_RODAR===false&&concepts.includes('RODAMIENTO'))concepts.splice(concepts.indexOf('RODAMIENTO'),1);
 el('concept').replaceChildren(...(concepts.length?concepts.map(k=>new Option(labels[k]+' · '+(variable(k)?'valor al cobrar':money(price(k))),k)):[new Option('Sin cobros disponibles','')]));
 if(concepts.includes(last))el('concept').value=last;
 pilotStateUI(p);
 toggleAmount(false);el('charge').disabled=!canCharge();

 const code=el('pilots').value;const records=state.cargos.filter(c=>c.CODIGO_PILOTO===code);
 if(p&&canRide(p))canjesUI(records,code);else{el('cards').replaceChildren();put(el('cards'),'p','Los descuentos de rodamiento están disponibles para pilotos habilitados.');}
 el('history').replaceChildren(...records.reverse().map(c=>{const a=document.createElement('article');a.textContent=fechaCO(c.FECHA_CARGO)+' · '+(labels[c.CONCEPTO]||c.CONCEPTO)+' · '+money(c.VALOR)+' · '+({'CUBIERTO_TARJETAS':'Cubierto con tarjetas','CUBIERTO_REINGRESO':'Cubierto por reingreso','ANULADO':'Anulado','PAGADO':'Pagado','ABIERTO':'Pendiente'}[c.ESTADO]||c.ESTADO);
 if(c.CONCEPTO==='RODAMIENTO'){
  put(a,'p','Periodo del '+fechaCO(c.PERIODO_LUNES)+' · Tarjetas '+money(c.CREDITO_TARJETA)+' · Saldo '+money(c.SALDO));
  for(const t of state.tarjetas.filter(t=>t.APLICADO_A_CARGO===c.ID_CARGO))put(a,'small',detalleCanje(t))
 }
 if(c.ESTADO==='ABIERTO'){
 if(state.pagos.some(p=>p.ID_CARGO===c.ID_CARGO&&p.ESTADO==='PENDIENTE')){a.append(' · En revisión');return a;}
 if(c.CONCEPTO==='RODAMIENTO'&&!canRide(p)){put(a,'small','Suspendido: el enlace de rodamiento no admite nuevos reportes.');}else addMessage(a,c,code);
 if(c.CONCEPTO==='REINGRESO'&&c.ID_SUSPENSION){const cancel=button('Anular reingreso sin pago',async()=>{if(confirm('¿Anular este cobro de reingreso? El piloto seguirá inactivo y podrás generar otro.'))await save26('anularReingreso',{id:c.ID_CARGO})});cancel.className='minor';a.append(cancel);}
 }return a;}));
 for(const p of state.pagos.filter(p=>p.CODIGO_PILOTO===code)){const a=document.createElement('p');a.textContent=fechaCO(p.FECHA_REPORTE)+' · '+p.MEDIO+' · '+money(p.VALOR)+' · '+p.ESTADO;if(p.ESTADO==='CONFIRMADO')put(a,'small','Confirmó: '+(p.CONFIRMADO_POR||'No registrado')+' · '+fechaCO(p.FECHA_CONFIRMACION));if(p.DRIVE_FILE_ID)a.append(ledgerButton('Ver comprobante',()=>showReceipt(p)));if(canVoidPayment(p))a.append(voidPaymentButton(p));if(p.ESTADO==='ANULADO')put(a,'small','Anulado por '+(p.ANULADO_POR||'No registrado')+' · '+(p.MOTIVO_ANULACION||'Sin motivo registrado'));el('history').append(a);}
 el('pending').replaceChildren(...state.pagos.filter(p=>p.ESTADO==='PENDIENTE').map(p=>{const a=document.createElement('article');a.textContent=p.CODIGO_PILOTO+' · '+money(p.VALOR)+' · '+p.MEDIO+' '+p.ADMIN_RECEPTOR;
 if(p.DRIVE_FILE_ID)a.append(ledgerButton('Ver comprobante',()=>showReceipt(p)));if(p.ORIGEN==='MANUAL')put(a,'small','Registro manual · '+finStaffName(p.REGISTRADO_POR));
 const cargo=state.cargos.find(c=>c.ID_CARGO===p.ID_CARGO);if(cargo?.CONCEPTO==='REINGRESO')put(a,'p','Reingreso: confirmar el pago habilita al piloto y cierra sus rodamientos pendientes sin registrarlos como ingreso.');
 for(const [label,aprobar] of [['Confirmar pago',true],['Rechazar',false]])a.append(button(label,async()=>{if(!confirm(label+' de '+p.CODIGO_PILOTO+'?'+(aprobar&&cargo?.CONCEPTO==='REINGRESO'?' Se reactivará al piloto y los rodamientos pendientes quedarán cubiertos por el reingreso.':'')))return;await request('review',{id:p.ID_PAGO,aprobar},session);await refresh();}));return a;}));}

if(el('pilot'))el('pilot').closest('section').hidden=true;
if(el('actualizar'))el('actualizar').onclick=()=>run(refresh);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&session&&state)run(refresh)});
el('charge').onclick=()=>{
 const codigo=el('pilots').value,concepto=el('concept').value;
 const manual=variable(concepto),amount=manual?Number(el('amount')?.value):price(concepto);
 if(manual&&(!state.valorManual||!el('amount')))return alert('Actualiza Contabilidad.');
 if(!Number.isSafeInteger(amount)||amount<1)return alert('Escribe un valor en pesos enteros sin puntos.');
 if(!canCharge()||!codigo||!confirm('¿Crear cobro para '+codigo+' por '+labels[concepto]+' de '+money(amount)+(concepto==='RODAMIENTO'?' · '+fechaCO(state.week)+' · Saldo estimado '+money(amount-rebaja(codigo,state.week)):'')+'?'))return;
 el('charge').disabled=true;
 run(async()=>{await request('charge',{codigo,concepto,amount,manual},session);toggleAmount(true);await refresh();el('pilots').value=codigo;render();el('history').scrollIntoView();}).finally(()=>el('charge').disabled=!canCharge());
};
function variable(k){return ['INSCRIPCION','REINGRESO'].includes(k)}
function toggleAmount(clear){
 if(!el('manualBox'))return;
 const k=el('concept').value;el('manualBox').hidden=!variable(k);const hint=el('chargeHint');if(hint)hint.textContent=({RODAMIENTO:'El rodamiento se genera automáticamente cada lunes. Usa el cobro individual solo si realmente falta y el sistema lo permite.',INSCRIPCION:'Solo para un piloto nuevo que aún no tenga inscripción registrada. Confirma el valor acordado.',REINGRESO:'Solo si el piloto cumple las condiciones de reingreso. Usa su expediente original.',SANCION_LEVE:'Selecciona este concepto únicamente si la sanción leve corresponde y debe cobrarse.',SANCION_GRAVE:'Selecciona este concepto únicamente si la sanción grave corresponde y debe cobrarse.'}[k]||'No hay nuevos cobros disponibles para este piloto.');el('charge').textContent=k?'Crear '+(labels[k]||'cobro').toLowerCase():'Sin cobro disponible';
 if(clear)el('amount').value='';
}
el('concept').onchange=()=>{toggleAmount(true);el('charge').disabled=!canCharge()};
el('pilots').onchange=()=>{toggleAmount(true);render()};
function put(parent,tag,s){const x=document.createElement(tag);x.textContent=s;parent.append(x);return x}
function pendientes(lunes){return (state.gastos||[]).filter(g=>!g.CORTE&&!g.ANULADO&&(!lunes||g.FECHA<=lunes))}
function suma(gs){return gs.reduce((s,g)=>s+Number(g.VALOR),0)}
function pagosParaCorte(){
 const usados=new Set(state.cortes.flatMap(c=>String(c.PAGOS_INCLUIDOS||'').split(',').map(x=>x.trim()).filter(Boolean)));
 return state.pagos.filter(p=>{const id=String(p.ID_PAGO||'').trim();if(p.ESTADO!=='CONFIRMADO'||!id||usados.has(id))return false;usados.add(id);return true;});
}
// Historial de pagos: anulación autorizada solo en corte abierto. Los cortes se vinculan por ID.
const ledgerKey=v=>String(v??'').trim();
const ledgerFold=v=>ledgerKey(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es');
function ledgerCutKey(c){return 'cut:'+ledgerKey(c.LUNES_CIERRE)}
function buildPaymentLedger(data){
 const cuts=(data.cortes||[]),assigned=new Map(),byCut=new Map();
 for(const c of cuts){const key=ledgerCutKey(c);const ids=new Set(ledgerKey(c.PAGOS_INCLUIDOS).split(',').map(ledgerKey).filter(Boolean));byCut.set(key,ids);for(const id of ids){if(!assigned.has(id))assigned.set(id,key)}}
 const pilots=new Map((data.pilotos||[]).map(p=>[ledgerKey(p.CODIGO),p]));
 const cargos=new Map((data.cargos||[]).map(c=>[ledgerKey(c.ID_CARGO),c]));
 const admins=new Map();
 for(const arr of [data.administradores,data.admins,data.receptores])if(Array.isArray(arr))for(const a of arr){const email=ledgerKey(a?.EMAIL||a?.email||a?.id),name=ledgerKey(a?.NOMBRE||a?.nombre||a?.name);if(email&&name)admins.set(ledgerFold(email),name)}
 const staff=value=>{const id=ledgerKey(value);return id?(admins.get(ledgerFold(id))||id):'No registrado'};
 const seen=new Set(),rows=[];
 for(const p of data.pagos||[]){
  const id=ledgerKey(p.ID_PAGO);if(!['CONFIRMADO','ANULADO'].includes(p.ESTADO)||!id||seen.has(id))continue;seen.add(id);
  const code=ledgerKey(p.CODIGO_PILOTO),pilot=pilots.get(code),cargo=cargos.get(ledgerKey(p.ID_CARGO)),concept=ledgerKey(cargo?.CONCEPTO||p.CONCEPTO),name=ledgerKey(pilot?.ALIAS||pilot?.NOMBRE||pilot?.NOMBRES);
  const verifier=ledgerKey(p.CONFIRMADO_POR),receiver=ledgerKey(p.ADMIN_RECEPTOR);
  const amount=Number(p.VALOR),cut=assigned.get(id)||'open',medium=ledgerKey(p.MEDIO).toUpperCase();
  rows.push({id,p,code,name,concept,verifier,verifierName:staff(verifier),receiver,receiverName:staff(receiver),medium,amount:Number.isFinite(amount)?amount:0,cut,receipt:!!p.DRIVE_FILE_ID});
 }
 rows.sort((a,b)=>ledgerKey(b.p.FECHA_CONFIRMACION||b.p.FECHA_REPORTE).localeCompare(ledgerKey(a.p.FECHA_CONFIRMACION||a.p.FECHA_REPORTE))||b.id.localeCompare(a.id));
 return {rows,cuts,byCut,staff};
}
function filterPaymentLedger(index,filters){
 const q=ledgerFold(filters.q).split(/\s+/).filter(Boolean);
 return index.rows.filter(r=>(filters.cut==='void'?r.p.ESTADO==='ANULADO':r.p.ESTADO==='CONFIRMADO'&&(filters.cut==='all'||r.cut===filters.cut))&&(!filters.admin||ledgerFold(r.verifier||'__missing__')===filters.admin)&&(!filters.medium||r.medium===filters.medium)&&q.every(v=>ledgerFold([r.code,r.name,r.concept,labels[r.concept]||'',r.verifier,r.verifierName,r.receiver,r.receiverName,r.id,r.medium].join(' ')).includes(v)));
}
let ledgerPage=20,ledgerIndex=null,receiptRevision=0,receiptWindow=null;
function ledgerButton(text,action){const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=action;return b}
function showReceipt(p,kind='receipt'){
 if(!p.DRIVE_FILE_ID)return;
 if(!receiptWindow){const d=document.createElement('dialog');d.className='payment-receipt-dialog';d.setAttribute('aria-label','Comprobante de pago');document.body.append(d);d.addEventListener('close',()=>{receiptRevision++;d.replaceChildren()});receiptWindow=d}
 const d=receiptWindow,revision=++receiptRevision;d.replaceChildren();put(d,'h2','Comprobante de pago');put(d,'p',(p.CODIGO_PILOTO||p.MOTIVO||'Gasto')+' · '+money(p.VALOR)+' · '+fechaCO(p.FECHA_REPORTE||p.FECHA)).className='receipt-meta';
 const close=ledgerButton('Cerrar comprobante',()=>d.close());d.append(close);const status=put(d,'p','Cargando comprobante…');status.setAttribute('role','status');
 if(!d.open)d.showModal();close.focus();
 request(kind,{id:p.ID_PAGO||p.ID_GASTO},session).then(result=>{if(revision!==receiptRevision||!d.open)return;const mime=String(result?.mime||'').toLowerCase();if(!['image/png','image/jpeg','image/jpg','image/webp','image/gif'].includes(mime)||!result?.data)throw Error('El comprobante no está disponible como imagen.');const img=document.createElement('img');img.alt='Comprobante de '+(p.ID_PAGO||p.ID_GASTO);img.onerror=()=>{status.textContent='No se pudo abrir la imagen del comprobante.';img.remove()};img.src='data:'+mime+';base64,'+result.data;status.textContent='';d.append(img)}).catch(e=>{if(revision===receiptRevision&&d.open)status.textContent=e.message||'No se pudo cargar el comprobante. Intenta nuevamente.'});
}
function populateLedgerSelect(node,options){const old=node.value;node.replaceChildren(...options.map(([value,label])=>new Option(label,value)));if(options.some(([v])=>v===old))node.value=old}
function refreshLedger(){
 if(!el('confirmedPayments'))return;ledgerIndex=buildPaymentLedger(state);
 const cuts=ledgerIndex.cuts.slice().sort((a,b)=>ledgerKey(b.LUNES_CIERRE).localeCompare(ledgerKey(a.LUNES_CIERRE)));
 populateLedgerSelect(el('ledgerCut'),[['open','Corte en curso · sin cierre'],['all','Todos los pagos confirmados'],['void','Pagos anulados · auditoría'],...cuts.map(c=>[ledgerCutKey(c),'Corte del '+fechaCO(c.LUNES_CIERRE)])]);
 const verifiers=new Map();for(const r of ledgerIndex.rows){const id=ledgerFold(r.verifier||'__missing__');if(!verifiers.has(id))verifiers.set(id,r.verifier?r.verifierName:'Sin confirmador registrado')}
 populateLedgerSelect(el('ledgerAdmin'),[['','Todos los administradores'],...[...verifiers].sort((a,b)=>a[1].localeCompare(b[1],'es'))]);drawLedger();
}
function drawLedger(){
 if(!ledgerIndex)return;const cut=el('ledgerCut').value,admin=el('ledgerAdmin').value,medium=el('ledgerMedium').value,q=el('ledgerSearch').value;
 const rows=filterPaymentLedger(ledgerIndex,{cut,admin,medium,q}),total=rows.reduce((n,r)=>n+(r.p.ESTADO==='CONFIRMADO'?r.amount:0),0),info=el('ledgerCutInfo');info.replaceChildren();
 if(cut==='open')put(info,'span','Corte en curso: pagos confirmados que todavía no han sido incluidos en un corte aprobado.');
 else if(cut==='void')put(info,'span','Pagos anulados: conservan su comprobante, importe original y motivo, pero no suman al corte.');
 else if(cut==='all')put(info,'span','Historial completo: todos los pagos confirmados registrados, incluidos los que ya pertenecen a cortes aprobados.');
 else{const c=ledgerIndex.cuts.find(c=>ledgerCutKey(c)===cut);if(c){
  put(info,'strong','Corte del '+fechaCO(c.LUNES_CIERRE));put(info,'div','Cerrado: '+fechaCO(c.FECHA_HORA_CORTE||c.FECHA_APROBACION)+' · Aprobó: '+ledgerIndex.staff(c.APROBADO_POR));
  const ids=ledgerIndex.byCut.get(cut),cutRows=ledgerIndex.rows.filter(r=>r.cut===cut&&r.p.ESTADO==='CONFIRMADO'),recorded=Number(c.INGRESOS_CONFIRMADOS),actual=cutRows.reduce((n,r)=>n+r.amount,0);
  if(Number.isFinite(recorded))put(info,'div','Ingresos registrados en el cierre: '+money(recorded));
  if(ids?.size!==cutRows.length||(Number.isFinite(recorded)&&Math.abs(recorded-actual)>.01))put(info,'div','El detalle disponible no coincide con el cierre registrado. No se asignan pagos por fecha ni se modifican los valores del corte.');
 }}
 el('ledgerCount').textContent=rows.length;el('ledgerTotal').textContent=money(total);el('ledgerCash').textContent=money(rows.filter(r=>r.p.ESTADO==='CONFIRMADO'&&r.medium==='EFECTIVO').reduce((n,r)=>n+r.amount,0));el('ledgerBank').textContent=money(rows.filter(r=>r.p.ESTADO==='CONFIRMADO'&&r.medium==='TRANSFERENCIA').reduce((n,r)=>n+r.amount,0));
 const list=el('ledgerList');list.replaceChildren();if(!rows.length)put(list,'p','No hay pagos que coincidan con estos filtros.');
 for(const r of rows.slice(0,ledgerPage)){
  const card=put(list,'article','');card.className='pay-ledger-row';const left=put(card,'div','');put(left,'h3',r.code+(r.name&&r.name!==r.code?' · '+r.name:''));put(left,'small',(labels[r.concept]||r.concept||'Concepto no registrado')+' · '+(r.medium||'Medio no registrado'));put(card,'strong',money(r.amount)).className='pay-amount';
  const detail=put(card,'dl','');detail.className='pay-detail';const cells=[['Confirmó',r.verifierName],['Fecha de confirmación',fechaCO(r.p.FECHA_HORA_CONFIRMACION||r.p.FECHA_CONFIRMACION)],['Fecha de reporte',fechaCO(r.p.FECHA_REPORTE)],['Corte',r.cut==='open'?'En curso':fechaCO(r.cut.slice(4))]];
  if(r.medium==='EFECTIVO')cells.splice(1,0,['Recibió efectivo',r.receiverName]);for(const [title,value] of cells){const cell=put(detail,'div','');put(cell,'dt',title);put(cell,'dd',value)}
  if(r.receipt)card.append(ledgerButton('Ver comprobante',()=>showReceipt(r.p)));else put(card,'small','Sin comprobante adjunto').className='pay-no-receipt';
  if(r.p.ESTADO==='ANULADO'){put(card,'strong','ANULADO · no suma al corte');put(card,'small','Anuló: '+ledgerIndex.staff(r.p.ANULADO_POR)+' · '+fechaCO(r.p.FECHA_ANULACION));put(card,'p','Motivo: '+(r.p.MOTIVO_ANULACION||'No registrado'))}else if(canVoidPayment(r.p)){card.append(voidPaymentButton(r.p))}else if(r.cut!=='open')put(card,'small','Corte cerrado · protegido');
 }
 const more=el('ledgerMore');more.hidden=rows.length<=ledgerPage;more.textContent='Ver más pagos ('+Math.max(0,rows.length-ledgerPage)+')';
}
let voidBusy=false;
function canVoidPayment(p){return !!state?.anulacionPago&&p.ESTADO==='CONFIRMADO'&&!!p.ID_PAGO&&!state.cortes.some(c=>String(c.PAGOS_INCLUIDOS||'').split(',').map(s=>s.trim()).includes(String(p.ID_PAGO).trim()))}
function voidPaymentButton(p){const b=ledgerButton('Anular pago',async()=>{if(voidBusy||!canVoidPayment(p))return;const motivo=prompt('Motivo de anulación de '+p.CODIGO_PILOTO+' por '+money(p.VALOR)+' (ej. Pago duplicado):');if(motivo===null)return;if(motivo.trim().length<3||motivo.trim().length>160||/^[=+@-]/.test(motivo.trim()))return alert('Escribe un motivo válido de 3 a 160 caracteres.');if(!confirm('¿Anular el pago de '+p.CODIGO_PILOTO+' por '+money(p.VALOR)+'?\nSe descontará del corte en curso y se revisará el saldo del cobro. No se borrará el comprobante ni se devolverá dinero.'))return;voidBusy=true;b.disabled=true;try{await request('anularPagoConfirmado',{id:p.ID_PAGO,codigo:p.CODIGO_PILOTO,valor:Number(p.VALOR),motivo:motivo.trim()},session);await refresh();alert('Pago anulado. El saldo y el corte en curso se actualizaron.')}catch(e){alert(e.message+' Actualiza antes de intentar nuevamente.')}finally{voidBusy=false;b.disabled=false}});b.className='void-payment';return b}
function viewCutPayments(key){if(!ledgerIndex)return;if(el('financeSummary'))finNavigate('payments');el('ledgerCut').value=key;el('ledgerAdmin').value='';el('ledgerMedium').value='';el('ledgerSearch').value='';ledgerPage=20;drawLedger();el('confirmedPayments').scrollIntoView({block:'start',behavior:'smooth'})}
if(el('confirmedPayments')){
 for(const id of ['ledgerCut','ledgerAdmin','ledgerMedium'])el(id).onchange=()=>{ledgerPage=20;drawLedger()};
 el('ledgerSearch').oninput=()=>{ledgerPage=20;drawLedger()};
 el('ledgerMore').onclick=()=>{ledgerPage+=20;drawLedger()};
 el('ledgerRefresh').onclick=()=>run(refresh);
 el('showConfirmed').onclick=()=>viewCutPayments('open');el('showCurrentCutPayments').onclick=()=>viewCutPayments('open');
}
function cashByReceiver(pagos){
 const groups=new Map();let cash=0,transfers=0,other=0;
 for(const p of pagos){
  const value=Number(p.VALOR);if(!Number.isFinite(value))continue;
  const medium=String(p.MEDIO||'').trim().toUpperCase();
  if(medium==='EFECTIVO'){
   cash+=value;const receiver=String(p.ADMIN_RECEPTOR||'').trim();const key=receiver.toLowerCase()||'__missing__';
   const row=groups.get(key)||{receiver:receiver||'Sin receptor registrado',total:0,count:0};row.total+=value;row.count++;groups.set(key,row);
  }else if(medium==='TRANSFERENCIA')transfers+=value;else other+=value;
 }
 return {cash,transfers,other,groups:[...groups.values()].sort((a,b)=>b.total-a.total||a.receiver.localeCompare(b.receiver,'es'))};
}
function compensaciones(staff,balances,cuota,pago){
 const claves={david:'DAVID',carlitos:'CARLITOS',coy:'COY',daniel:'DANIEL',alejandra:'PAGO_ALEJANDRA'};
 const out=[];
 for(const [k,v] of balances){
 if(!Number.isSafeInteger(v)||v<0)throw Error('Revisa las cajas antes del cierre.');
 if(!v)continue;
 const a=staff.find(x=>x.EMAIL.trim().toLowerCase()===k);
 const b=a&&Object.hasOwn(claves,a.NOMBRE.trim().toLowerCase())?claves[a.NOMBRE.trim().toLowerCase()]:null;
 if(!b)continue;
 if(out.some(x=>x.b===b))throw Error('Revisa los responsables de efectivo repetidos.');
 const aplica=Math.min(v,b==='PAGO_ALEJANDRA'?pago:cuota);
 out.push({b,aplica,exceso:v-aplica});
 }
 return out.sort((x,y)=>x.b.localeCompare(y.b))
}
function liquidacionActual(){
 const pagos=pagosParaCorte(),pago=Number(el('corte').elements.alejandra.value||0),cuota=Math.floor(Math.max(0,suma(pagos)-suma(pendientes(state.hoy))-pago)/4);
 const cajas=finCashMap(pagos,finOpenTransfers(state));
 return {cuota,pago,ajustes:compensaciones(state.administradores||[],new Map(cajas.map(r=>[r.id,r.balance])),cuota,pago)}
}
const etiquetasCaja={DAVID:'David',CARLITOS:'Carlitos',COY:'Coy',DANIEL:'Daniel',PAGO_ALEJANDRA:'Alejandra'};
function presentarCruce(target){
 const box=put(target,'section','');box.style.cssText='padding:14px;background:#102943;color:white;border-radius:16px;grid-column:1/-1;margin:10px 0';
 const title=put(box,'strong','Reparto después del efectivo');title.style.color='#ffe094';
 try{const {cuota,pago,ajustes}=liquidacionActual();
 for(const [k,nombre] of Object.entries(etiquetasCaja)){
 const {aplica,exceso}=ajustes.find(x=>x.b===k)||{aplica:0,exceso:0},parte=k==='PAGO_ALEJANDRA'?pago:cuota;
 const r=put(box,'div','');r.style.cssText='padding:11px 0;border-bottom:1px solid #ffffff30';
 const t=put(r,'strong',nombre+' · '+(exceso?'Devuelve a caja '+money(exceso):'Por recibir '+money(parte-aplica)));t.style.color=exceso?'#ffdc89':'white';
 const line=put(r,'small','Asignado '+money(parte)+' · Efectivo en mano '+money(aplica+exceso));line.style.cssText='display:block;color:#d9e6f6;margin-top:5px';
 }
 const note=put(box,'small','Al aprobar, el efectivo que cada persona conserva cuenta como abono a su parte. Lo que ya entregó a otra caja no se descuenta. La caja de oficina se mantiene separada.');note.style.cssText='display:block;color:#e4ebf5;padding-top:10px';
 }catch(e){put(box,'div',e.message)}
}
function renderCashPreview(pagos){
 const target=el('cashByAdmin');if(!target)return;
 const result=cashByReceiver(pagos);el('cashTotal').textContent=money(result.cash);el('transferTotal').textContent=money(result.transfers);target.replaceChildren();
 if(!result.groups.length)put(target,'p','Todavía no hay pagos en efectivo confirmados sin corte.');
 for(const row of result.groups){
  const card=put(target,'div','');card.className='cash-admin-row';
  const info=put(card,'div','');put(info,'strong',row.receiver);put(info,'small',row.count+' pago'+(row.count===1?' confirmado':'s confirmados'));
  put(card,'b',money(row.total));
 }
 if(state.cruceEfectivo)presentarCruce(target);
 if(result.other)put(target,'p','Otros medios sin clasificar: '+money(result.other));
}
function totalizar(){
 const date=el('corte').elements.lunes.value;
 if(el('cardSum'))el('cardSum').textContent=date?'Descuentos por tarjetas: '+money(suma(tarjetasCorte(date)))+' · Ya reflejados en los saldos.':'';
 const lunes=el('corte').elements.lunes.value,gs=pendientes(state.hoy);
 const pagos=pagosParaCorte();
 renderCashPreview(pagos);
 el('sum').textContent=gs.length+' gastos sin corte hasta hoy · '+money(suma(gs));
 if(el('paymentSum'))el('paymentSum').textContent=pagos.length+' pagos confirmados sin corte · '+money(suma(pagos))+' (valor al actualizar; se incluirán los nuevos pagos confirmados al aprobar).';
}
function detalleGasto(box,g){
 put(box,'p',g.MOTIVO+' · '+money(g.VALOR)+(g.CATEGORIA?' · '+g.CATEGORIA:''));
 put(box,'small',fechaCO(g.FECHA)+' · '+g.REGISTRADO_POR);if(g.DRIVE_FILE_ID&&state.finanzasV2)box.append(ledgerButton('Ver comprobante',()=>showReceipt(g,'comprobanteGasto')));
}
let saving=false;
async function save26(action,p,done){
 if(saving)return;
 saving=true;
 try{await request(action,p,session);if(done)done();await refresh()}
 catch(e){alert(e.message+' Revisa el historial antes de repetir la operación.');throw e}
 finally{saving=false}
}
if(el('expense')){
 el('corte').elements.lunes.onchange=totalizar;el('corte').elements.alejandra.addEventListener('input',totalizar);
 if(el('cashRefresh'))el('cashRefresh').onclick=()=>run(refresh);
 const f=el('expense');
 f.oninput=()=>{delete f.dataset.key;el('expenseMsg').textContent=''};
 f.onsubmit=e=>{
  e.preventDefault();
  const motivo=f.elements.motivo.value.trim(),valor=Number(f.elements.valor.value),fecha=f.elements.fecha.value;
  if(!motivo||!Number.isSafeInteger(valor)||valor<1)return alert('Escribe un motivo y un valor válido.');
  if(pendientes().some(g=>g.FECHA===fecha&&g.MOTIVO===motivo&&Number(g.VALOR)===valor)&&!confirm('Ya existe un gasto igual. ¿Registrar otro?'))return;
  const id=f.dataset.key||('g'+crypto.randomUUID());f.dataset.key=id;
  run(async()=>{const file=f.elements.proof?.files[0],image=file?await finFile(file):'';await save26('gasto',{id,motivo,valor,fecha,categoria:f.elements.category?.value||'OTROS',image},()=>{f.reset();delete f.dataset.key;el('expenseMsg').textContent='Guardado · '+motivo+' · '+money(valor)})})
 };
}
function mostrarCortes(){
 if(!el('expense'))return;
 const fecha=el('expense').elements.fecha;fecha.max=state.hoy;if(!fecha.value)fecha.value=state.hoy;
 const form=el('corte'),lunes=form.elements.lunes;
 if(state.inicioOperativo)lunes.min=state.inicioOperativo;
 lunes.max=state.hoy;
 lunes.disabled=!operacionActiva();
 if(state.inicioOperativo)lunes.step='7';
 if(!lunes.value&&operacionActiva())lunes.value=state.week;
 form.querySelector('button[type=submit],button').disabled=!operacionActiva();
 if(el('inicioCorte'))el('inicioCorte').textContent=operacionActiva()?'El lunes identifica la semana. El corte incluye pagos confirmados y gastos registrados hasta el momento de aprobarlo, incluso si se realiza en otro día.':'Primer corte oficial a partir del '+fechaCO(state.inicioOperativo)+'.';
 totalizar();
 const exp=el('expenses'),gs=pendientes().reverse(),wasOpen=exp.querySelector('details[open]');
 exp.replaceChildren();
 const list=put(exp,'details','');list.open=!!wasOpen;
 put(list,'summary',gs.length+' gastos sin incluir en corte · '+money(suma(gs)));
 for(const g of gs){
  const row=put(list,'article','');detalleGasto(row,g);
  row.append(button('Anular gasto',async()=>{if(confirm('¿Anular '+g.MOTIVO+' por '+money(g.VALOR)+'?'))await save26('gasto',{anular:true,id:g.ID_GASTO})}));
 }
 const box=el('cortes'),opened=Array.from(box.querySelectorAll('details[open]'),d=>d.dataset.week);
 box.replaceChildren();
 if(!state.cortes.length)put(box,'p','Aquí aparecerá cada corte cuando lo apruebes.');
 for(const c of state.cortes.slice().reverse()){
  const lunes=c.LUNES_CIERRE,d=put(box,'details','');d.dataset.week=lunes;d.open=opened.includes(lunes);
  const head=put(d,'summary','');let total=0;
  put(d,'small','Aprobó '+c.APROBADO_POR+' · Cierre real: '+fechaCO(c.FECHA_HORA_CORTE||c.FECHA_APROBACION));
  d.append(ledgerButton('Ver pagos y comprobantes del corte',()=>viewCutPayments(ledgerCutKey(c))));
  put(d,'p','Ingresos '+money(c.INGRESOS_CONFIRMADOS)+' · Gastos '+money(c.OTROS_GASTOS)+' · Alejandra '+money(c.PAGO_ALEJANDRA)+' · Resultado '+money(c.UTILIDAD_REPARTIBLE));
  const ids=String(c.CREDITOS_INCLUIDOS||'').split(',');
  put(d,'p','Descuentos por tarjetas '+money(c.DESCUENTO_TARJETAS||0)+' · Ya aplicados al rodamiento');
  for(const t of state.tarjetas.filter(x=>ids.includes(x.ID_CREDITO)))put(d,'small',detalleCanje(t));
  for(const g of state.gastos.filter(g=>g.CORTE===lunes))detalleGasto(d,g);
  if(state.finanzasV2){const tids=String(c.TRASLADOS_INCLUIDOS||'').split(',');for(const t of (state.traslados||[]).filter(t=>tids.includes(t.ID_TRASLADO)))put(d,'small','Entrega interna: '+finStaffName(t.ORIGEN)+' → '+finStaffName(t.DESTINO)+' · '+money(t.VALOR));}
  for(const [beneficiario,name] of Object.entries({DAVID:'David',CARLITOS:'Carlitos',COY:'Coy',DANIEL:'Daniel',PAGO_ALEJANDRA:'Alejandra'})){
   const events=state.entregas.filter(e=>e.LUNES_CIERRE===lunes&&e.BENEFICIARIO===beneficiario),last=events.at(-1);
   const due=Number(c[beneficiario]),paid=Number(last?.TOTAL_ENTREGADO||0),left=due-paid;
   total+=left;
   const row=put(d,'article','');
   if(!left)row.className='paid';
   put(row,'strong',name+' · '+(!due?'Sin pago asignado':!left?'Pagado':paid?'Parcial':'Pendiente'));
   put(row,'p','Asignado '+money(due)+' · Entregado '+money(paid)+' · Saldo '+money(left));
   const cruce=(state.cruces||[]).find(x=>x.LUNES_CIERRE===lunes&&x.BENEFICIARIO===beneficiario);if(Number(cruce?.DEVOLVER)>0)put(row,'p','Excedente a devolver a caja al cierre · '+money(cruce.DEVOLVER));for(const e of events)put(row,'small',fechaCO(e.FECHA_HORA)+' · '+(e.TIPO==='EFECTIVO_APLICADO'?'Efectivo aplicado al cierre ':e.TIPO==='REVERSO'?'Corrección ':'Entrega ')+money(e.ABONO)+' · '+e.REGISTRADO_POR);
   const record=async(abono,reverso=false)=>{
    if(!Number.isSafeInteger(abono)||abono<=0||(!reverso&&abono>left))return alert('Ingresa pesos enteros sin superar el saldo.');
    if(confirm('Corte '+fechaCO(lunes)+' · '+name+'\n'+(reverso?'¿Anular el registro de la última entrega de ':'¿Confirmas que ya entregaste ')+money(abono)+'?\nSolo se actualiza el registro.'))await save26('entregaCorte',{lunes,beneficiario,abono,reverso,previous:last?.ID_MOVIMIENTO||''});
   };
   if(left>0)row.append(button('Marcar pagado',()=>record(left)),button('Abonar',()=>{const v=prompt('Valor entregado a '+name+' en pesos, sin puntos. Saldo '+money(left));if(v!==null)return record(Number(v))}));
   if(last?.ABONO>0&&last.TIPO!=='EFECTIVO_APLICADO'){const undo=button('Corregir última entrega',()=>record(Number(last.ABONO),true));undo.className='minor';row.append(undo)}
  }
  head.textContent=fechaCO(lunes)+' · '+(total?'Por entregar '+money(total):'Sin saldo pendiente');
 }
}
el('corte').onsubmit = event => {
  event.preventDefault();
  const form = event.currentTarget;
  if(!operacionActiva())return alert('La operación oficial comienza el '+state.inicioOperativo+'.');
  const gastos=pendientes(state.hoy),p = {lunes:form.elements.lunes.value,pagoAlejandra:Number(form.elements.alejandra.value),
    idsTarjetas:tarjetasCorte(form.elements.lunes.value).map(t=>t.ID_CREDITO),otrosGastos:suma(gastos),idsGastos:gastos.map(g=>g.ID_GASTO),...(state.finanzasV2?{idsPagos:pagosParaCorte().map(p=>p.ID_PAGO),idsTraslados:finOpenTransfers(state).map(t=>t.ID_TRASLADO)}:{})};
  let detalle='';if(state.cruceEfectivo){try{p.ajustes=liquidacionActual().ajustes;detalle=p.ajustes.map(x=>'\n'+etiquetasCaja[x.b]+': se aplica '+money(x.aplica)+(x.exceso?' · devuelve '+money(x.exceso):'')).join('')}catch(err){return alert(err.message)}}
  if (!confirm('¿Aprobar el corte del ' + fechaCO(p.lunes) + ' con ' + money(p.pagoAlejandra) +
      ' para Alejandra y ' + money(p.otrosGastos) + ' en otros gastos?'+detalle+'\nDescuentos ya aplicados por tarjetas: '+money(suma(tarjetasCorte(p.lunes)))+'\nSe incluirán los pagos confirmados sin corte. Si existen cambios desde la última consulta, actualiza antes de aprobar. Los pendientes quedarán para el siguiente cierre.')) return;
  run(async () => {
    const b=form.querySelector('button[type=submit],button');b.disabled=true;
    try{
     const result=await request('aprobarCorte',p,session);
     form.reset();
     if(el('cutStatus'))el('cutStatus').textContent=result?.fechaHora?'Corte aprobado el '+fechaCO(result.fechaHora)+' · '+result.cantidadPagos+' pagos · '+money(result.ingresos):'Corte aprobado.';
     await refresh();
    }finally{b.disabled=!operacionActiva()}
  });
};

function addMessage(a,c,code){
 if(state.portalActivo&&state.accesosPiloto?.includes(code)){put(a,'small','Disponible en Mi FUSAYA.');return}
 const pilot=state.pilotos.find(p=>p.CODIGO===code),number=String(pilot.WHATSAPP);
 const message=['*FUSAYA MOTOS*','Hola, '+pilot.ALIAS+' ('+code+').',labels[c.CONCEPTO]||c.CONCEPTO,...(c.CONCEPTO==='RODAMIENTO'?['Semana del '+fechaCO(c.PERIODO_LUNES)]:[]),...(Number(c.CREDITO_TARJETA)>0?['Rodamiento: '+money(c.VALOR),'Descuento por tarjetas: '+money(c.CREDITO_TARJETA)]:[]),'Total: *'+money(c.SALDO)+' COP*','Destino: '+state.bank,'Llave: '+state.key,'','*¿Cómo reportar el pago?*','🏦 *Transferencia:* Envía el total a la llave indicada. Abre tu enlace, elige TRANSFERENCIA, adjunta una foto o captura del comprobante (JPG/PNG) y pulsa Enviar reporte.','💵 *Efectivo:* Entrega el total a un administrador autorizado. Abre tu enlace, elige EFECTIVO, selecciona quién recibió el dinero y pulsa Enviar reporte.','','Tu pago quedará pendiente hasta que la administración lo confirme.',...(c.CONCEPTO==='REINGRESO'?['Tu estado seguirá inactivo hasta que un administrador confirme el reingreso.']:[]),'🔗 *Tu enlace personal de pago:*',enlacePagoOficial(c.ENLACE_PAGO),'No compartas este enlace con otras personas.'].join('\n');
 const link=document.createElement('a');link.textContent='Enviar por WhatsApp';link.target='_blank';link.rel='noopener noreferrer';link.href='https://wa.me/'+(number.length===10?'57':'')+number+'?text='+encodeURIComponent(message);
 a.append(document.createElement('br'),link,button('Copiar mensaje',async()=>{await navigator.clipboard.writeText(message);link.textContent='Copiado · Abrir WhatsApp';}));
}
const rateNames=['RODAMIENTO','SANCION_LEVE','SANCION_GRAVE'];
let dirtyRates=false,baseRates,working=false;
function weeklyPlan(){
 const active=state.pilotos.filter(p=>canRide(p)&&p.LISTO_RODAR!==false).map(p=>p.CODIGO).sort();
 const missing=[],ready=[];
 for(const code of active){
  const c=state.cargos.find(c=>c.CODIGO_PILOTO===code&&c.PERIODO_LUNES===state.week&&c.ESTADO!=='ANULADO'&&['RODAMIENTO','INSCRIPCION','REINGRESO'].includes(c.CONCEPTO));
  if(!c)missing.push(code);
  else if(c.ESTADO==='ABIERTO'&&Number(c.SALDO)>0&&!state.pagos.some(p=>p.ID_CARGO===c.ID_CARGO&&['PENDIENTE','CONFIRMADO'].includes(p.ESTADO)))ready.push(c);
 }
 return {active,missing,ready};
}
function weeklyView(){
 const gen=el('generate'),auto=!!(state.portalActivo&&state.automatico);gen.hidden=auto;
 const notice=el('weeklyMode');if(notice)notice.textContent=auto?'Rodamiento automático cada lunes: aparece en Mis cobros del piloto con los descuentos aplicables. No necesitas generar mensajes. WhatsApp es solo una alternativa para pilotos sin acceso activo.':'Automatización no confirmada. Usa el respaldo manual solo si administración lo autoriza; crea los cobros que falten, no confirma pagos.';
 const {active,missing,ready}=weeklyPlan();
 el('weekSummary').textContent=!operacionActiva()?'Inicio oficial: '+fechaCO(state.inicioOperativo)+' · '+active.length+' pilotos habilitados. La generación de cobros se habilitará ese día.':'Semana del '+fechaCO(state.week)+' · '+money(price('RODAMIENTO'))+' por piloto · '+active.length+' habilitados · '+missing.length+' pendientes de generación · '+ready.length+(ready.length===1?' cobro abierto':' cobros abiertos');
 el('generate').disabled=auto||working||!operacionActiva()||!active.length||!state.week;
 el('weeklyList').replaceChildren(...ready.map(c=>{
  const a=document.createElement('article');
  a.textContent=c.CODIGO_PILOTO+' · '+labels[c.CONCEPTO]+' · '+money(c.SALDO);
  addMessage(a,c,c.CODIGO_PILOTO);if(state.portalActivo&&state.accesosPiloto?.includes(c.CODIGO_PILOTO)){const pilot=state.pilotos.find(p=>p.CODIGO===c.CODIGO_PILOTO),phone=String(pilot?.WHATSAPP||'').replace(/\D/g,'');if(/^3\d{9}$/.test(phone)||/^573\d{9}$/.test(phone)){const link=put(a,'a','Enviar recordatorio por WhatsApp');link.target='_blank';link.rel='noopener noreferrer';link.href='https://wa.me/'+(phone.length===10?'57':'')+phone+'?text='+encodeURIComponent('Hola '+(pilot.ALIAS||pilot.CODIGO)+'. Tienes pendiente '+(labels[c.CONCEPTO]||c.CONCEPTO)+' por '+money(c.SALDO)+'. Consulta y reporta tu pago desde Mi FUSAYA: https://pilotos.fusaya.com.co/');}}return a;
 }));
 if(!dirtyRates){
  baseRates=Object.fromEntries(rateNames.map(k=>[k,price(k)]));
  for(const k of rateNames)el('ratesForm').elements[k].value=baseRates[k];
 }
}
if(el('weekBox')){
 el('ratesForm').oninput=()=>{dirtyRates=true;el('savedRates').textContent='Cambios sin guardar.'};
 el('ratesForm').onsubmit=e=>{
  e.preventDefault();const f=e.currentTarget,b=f.querySelector('button');
  const rates=Object.fromEntries(rateNames.map(k=>[k,Number(f.elements[k].value)]));
  if(!confirm('¿Guardar estos valores para los próximos cobros?\n'+rateNames.map(k=>labels[k]+' · '+money(rates[k])).join('\n')))return;
  b.disabled=true;
  run(async()=>{
   try{await request('rates',{rates,previous:baseRates},session);}
   catch(err){dirtyRates=false;el('savedRates').textContent=err.message+' Pulsa Actualizar pilotos para recargar los valores.';throw err}
   dirtyRates=false;el('savedRates').textContent='Valores guardados.';await refresh();
  }).finally(()=>b.disabled=false);
 };
 el('generate').onclick=()=>{
  if(working||!operacionActiva())return;
  const {active,missing,ready}=weeklyPlan();
  const status=el('weeklyStatus');
  if(dirtyRates){status.textContent='Guarda los valores antes de crear cobros.';el('tarifas').open=true;return}
  if(!missing.length){status.textContent=ready.length?'Los cobros abiertos aparecen abajo. No se duplicaron cobros.':'No hay cobros pendientes de crear para esta semana.';return}
  const amount=price('RODAMIENTO'),week=state.week;
  const dto=missing.reduce((sum,code)=>sum+rebaja(code,week),0);
  if(!confirm('Semana del '+fechaCO(week)+'\n¿Crear '+missing.length+' cobros con base de '+money(amount)+'?\nDescuentos por tarjetas: '+money(dto)+'\nTotal estimado: '+money(amount*missing.length-dto)+'\nRevisa cada saldo en Mi FUSAYA.'))return;
  working=true;el('generate').disabled=true;status.textContent='Creando los cobros pendientes…';
  run(async()=>{
   try{
    const count=await request('weekly',{week,amount,codes:active},session);
    await refresh();status.textContent='Cobros nuevos: '+count+'. Revisa los saldos en cada cuenta.';
   }catch(err){status.textContent=err.message+' Actualiza la lista antes de volver a intentarlo.';throw err}
  }).finally(()=>{working=false;el('generate').disabled=!operacionActiva()||!weeklyPlan().active.length;});
 };
}

function enlacePagoOficial(value){
 try{const u=new URL(value);if(u.origin==='https://fusayatarifas.github.io'&&u.pathname==='/fusaya-admin-app/contabilidad/pagar.html')return 'https://pagos.fusaya.com.co/'+u.search+u.hash;}catch{}
 return value;
}

// Panel financiero por módulos. La contabilidad existente continúa siendo la fuente de verdad.
const finPages={summary:['financeSummary'],payments:['manualPayment','payPending','confirmedPayments'],cash:['cashModule'],weekly:['weekBox','rateSection'],pilot:['pilotRegistry','pilotPayments'],loyalty:['quickCards'],expenses:['expenseSection'],cuts:['cutSection'],reports:['reportsModule']};
let finPage='summary',finBusy=false,finReportRows=[];
function finNavigate(page,scroll=true){if(!finPages[page])return;finPage=page;const nav=document.querySelector('.fin-nav');if(nav)nav.dataset.screen=page==='summary'?'summary':'task';const title=el('finModuleTitle');if(title)title.textContent=({payments:'Pagos',cash:'Cajas',weekly:'Rodamientos',pilot:'Pilotos y cobros',loyalty:'Fidelización',expenses:'Gastos',cuts:'Cortes',reports:'Informes'}[page]||'');
 for(const [key,ids] of Object.entries(finPages))for(const id of ids){const n=el(id);if(n)n.hidden=key!==page||(id==='manualPayment'&&!state?.finanzasV2)}
 document.querySelectorAll('.fin-nav [data-fin]').forEach(b=>{if(b.dataset.fin===page)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
 if(scroll)document.querySelector('.fin-nav')?.scrollIntoView({block:'start',behavior:'smooth'});
}
const finNum=v=>Number.isFinite(Number(v))?Number(v):0;
const finSum=(rows,field='VALOR')=>rows.reduce((a,r)=>a+finNum(r[field]),0);
function finStaffName(id){const k=String(id||'').trim().toLowerCase();return (state.administradores||[]).find(a=>String(a.EMAIL).toLowerCase()===k)?.NOMBRE||id||'Sin receptor registrado'}
function finOpenTransfers(data){const used=new Set((data.cortes||[]).flatMap(c=>String(c.TRASLADOS_INCLUIDOS||'').split(',').map(s=>s.trim()).filter(Boolean)));return(data.traslados||[]).filter(r=>r.ID_TRASLADO&&!used.has(r.ID_TRASLADO)&&r.ESTADO==='REGISTRADO')}
function finCashMap(payments,transfers){const rows=new Map(),get=id=>{const key=String(id||'').trim().toLowerCase()||'__missing__';if(!rows.has(key))rows.set(key,{id:key,received:0,incoming:0,outgoing:0,balance:0});return rows.get(key)};
 for(const p of payments)if(String(p.MEDIO).toUpperCase()==='EFECTIVO'){const r=get(p.ADMIN_RECEPTOR);r.received+=finNum(p.VALOR)}
 for(const t of transfers){get(t.ORIGEN).outgoing+=finNum(t.VALOR);get(t.DESTINO).incoming+=finNum(t.VALOR)}
 for(const r of rows.values())r.balance=r.received+r.incoming-r.outgoing;return [...rows.values()].sort((a,b)=>b.balance-a.balance)
}
function finMetric(box,label,value){const d=put(box,'div','');put(d,'small',label);put(d,'b',value);return d}
function finWarning(box,label){return put(box,'p',label).className='fin-warning'}
function finSummary(){const payments=pagosParaCorte(),cash=cashByReceiver(payments),pending=state.pagos.filter(p=>p.ESTADO==='PENDIENTE'),expenses=pendientes(state.hoy),debt=state.cargos.filter(c=>c.ESTADO==='ABIERTO'&&finNum(c.SALDO)>0);
 const values={finDate:'Corte en curso · '+fechaCO(state.hoy),finIncome:money(finSum(payments)),finCash:money(cash.cash),finBank:money(cash.transfers),finPending:pending.length+' · '+money(finSum(pending)),finExpense:money(finSum(expenses)),finResult:money(finSum(payments)-finSum(expenses)),finDebt:money(finSum(debt,'SALDO'))};
 for(const [id,value] of Object.entries(values))el(id).textContent=value;
 const current=state.cargos.filter(c=>c.PERIODO_LUNES===state.week&&c.CONCEPTO==='RODAMIENTO'&&c.ESTADO!=='ANULADO'),weekly=el('finWeekly');weekly.replaceChildren();
 finMetric(weekly,'Habilitados',state.pilotos.filter(canRide).length);finMetric(weekly,'Rodamientos cubiertos',current.filter(c=>['PAGADO','CUBIERTO_TARJETAS','CUBIERTO_REINGRESO'].includes(c.ESTADO)).length);finMetric(weekly,'Rodamientos abiertos',current.filter(c=>c.ESTADO==='ABIERTO').length);finMetric(weekly,'Saldo de esta semana',money(finSum(current.filter(c=>c.ESTADO==='ABIERTO'),'SALDO')));finMetric(weekly,'Pilotos en mora',state.pilotos.filter(p=>statusKey(p)==='EN_MORA').length);finMetric(weekly,'Descuentos de esta semana',money(finSum(current,'CREDITO_TARJETA')));
 const alerts=el('finAlerts');alerts.replaceChildren();const duplicates=new Map();for(const p of state.pagos.filter(p=>p.ESTADO==='CONFIRMADO')){if(!p.ID_CARGO)continue;duplicates.set(p.ID_CARGO,(duplicates.get(p.ID_CARGO)||0)+1)}const dup=[...duplicates.values()].filter(n=>n>1).length;
 if(pending.length)finWarning(alerts,pending.length+' pagos por verificar. No cuentan como ingresos.');
 if(dup)finWarning(alerts,dup+' cobros tienen varios pagos confirmados. Revisa el historial antes de cerrar.');
 if(cash.other)finWarning(alerts,'Hay '+money(cash.other)+' en medios sin clasificar.');
 if(cash.groups.some(r=>r.receiver==='Sin receptor registrado'))finWarning(alerts,'Hay efectivo sin receptor identificado. Revisa el historial.');
 if(finCashMap(payments,finOpenTransfers(state)).some(r=>r.balance<0))finWarning(alerts,'Hay una diferencia negativa entre cajas. Corrige los traslados antes de aprobar.');
 if(!alerts.childElementCount)put(alerts,'p','No se detectaron alertas en los registros consultados.').className='fin-success';
}
function finOptions(node,items){const previous=node.value;node.replaceChildren(...items.map(([value,name])=>new Option(name,value)));if(items.some(x=>x[0]===previous))node.value=previous}
function finEligibleCharges(){const active=new Set(state.pilotos.filter(canRide).map(p=>p.CODIGO)),busy=new Set(state.pagos.filter(p=>['PENDIENTE','CONFIRMADO'].includes(p.ESTADO)).map(p=>p.ID_CARGO));return state.cargos.filter(c=>c.ESTADO==='ABIERTO'&&finNum(c.SALDO)>0&&!busy.has(c.ID_CARGO)&&(c.CONCEPTO!=='RODAMIENTO'||active.has(c.CODIGO_PILOTO)))}
function finManualRefresh(){const f=el('manualPayForm'),charges=finEligibleCharges(),codes=new Set(charges.map(c=>c.CODIGO_PILOTO));finOptions(f.elements.pilot,[['','Selecciona piloto'],...state.pilotos.filter(p=>codes.has(p.CODIGO)).map(p=>[p.CODIGO,p.CODIGO+' · '+p.ALIAS])]);finOptions(f.elements.receiver,[['','Selecciona receptor'],...(state.administradores||[]).filter(a=>a.EFECTIVO).map(a=>[a.EMAIL,a.NOMBRE])]);finManualCharges()}
function finManualCharges(){const f=el('manualPayForm');finOptions(f.elements.charge,[['','Selecciona cobro'],...finEligibleCharges().filter(c=>c.CODIGO_PILOTO===f.elements.pilot.value).map(c=>[c.ID_CARGO,(labels[c.CONCEPTO]||c.CONCEPTO)+' · '+fechaCO(c.PERIODO_LUNES||c.FECHA_CARGO)+' · '+money(c.SALDO)])]);finManualAmount()}
function finManualAmount(){const f=el('manualPayForm'),c=finEligibleCharges().find(c=>c.ID_CARGO===f.elements.charge.value);el('manualValue').textContent=c?money(c.SALDO):'—';f.querySelector('button').disabled=!c||finBusy||!state.finanzasV2;const cash=f.elements.medium.value==='EFECTIVO';el('manualReceiver').hidden=!cash;f.elements.receiver.required=cash;el('manualPhoto').hidden=cash;f.elements.photo.required=!cash}
function finFile(file){if(!file)return Promise.resolve('');if(file.size>6*1024*1024||file.size===0||(!['image/png','image/jpeg'].includes(file.type)&&!/\.(jpg|jpeg|png)$/i.test(file.name)))return Promise.reject(Error('Adjunta JPG o PNG de hasta 6 MB.'));return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=()=>reject(Error('No se pudo leer la imagen.'));r.readAsDataURL(file)})}
function finCutOptions(includeAudit=false){return [['open','Corte en curso'],['all','Todos los cortes'],...state.cortes.slice().reverse().map(c=>[String(c.LUNES_CIERRE),'Corte del '+fechaCO(c.LUNES_CIERRE)]),...(includeAudit?[['void','Anulados']]:[])]}
function finCashRefresh(){const open=pagosParaCorte(),rows=finCashMap(open,finOpenTransfers(state)),list=el('finCashList');list.replaceChildren();if(!rows.length)put(list,'p','Todavía no hay efectivo confirmado en este corte.');
 for(const r of rows){const row=put(list,'div','');row.className='fin-row';const info=put(row,'div','');put(info,'strong',r.id==='__missing__'?'Sin receptor registrado':finStaffName(r.id));put(info,'small','Recibido '+money(r.received)+' · Entradas '+money(r.incoming)+' · Entregas '+money(r.outgoing));put(row,'b',money(r.balance));if(r.balance<0)row.classList.add('fin-warning')}
 const f=el('cashTransfer'),staff=(state.administradores||[]).filter(a=>a.EFECTIVO);el('cashTransferBox').hidden=!state.finanzasV2;for(const field of ['from','to'])finOptions(f.elements[field],[['','Selecciona administrador'],...staff.map(a=>[a.EMAIL,a.NOMBRE])]);finOptions(el('cashHistoryCut'),finCutOptions(true));finCashHistory();finReconcile();
}
function finCashHistory(){const v=el('cashHistoryCut').value,box=el('cashHistory');box.replaceChildren();const assigned=new Map();for(const c of state.cortes)for(const id of String(c.TRASLADOS_INCLUIDOS||'').split(',').filter(Boolean))assigned.set(id,String(c.LUNES_CIERRE));
 const rows=(state.traslados||[]).filter(t=>v==='all'||(v==='void'?t.ESTADO==='ANULADO':t.ESTADO==='REGISTRADO'&&(v==='open'?!assigned.has(t.ID_TRASLADO):assigned.get(t.ID_TRASLADO)===v))).slice().reverse();
 if(!rows.length)put(box,'p','No hay entregas registradas para este filtro.');
 for(const t of rows){const a=put(box,'article','');put(a,'strong',finStaffName(t.ORIGEN)+' → '+finStaffName(t.DESTINO)+' · '+money(t.VALOR));put(a,'p',t.MOTIVO+' · '+fechaCO(t.FECHA_HORA));put(a,'small','Registró '+finStaffName(t.REGISTRADO_POR)+' · '+(assigned.has(t.ID_TRASLADO)?'Corte del '+fechaCO(assigned.get(t.ID_TRASLADO)):t.ESTADO==='ANULADO'?'Anulado':'Corte en curso'));
 if(t.ESTADO==='ANULADO')put(a,'small','Anuló '+finStaffName(t.ANULADO_POR)+' · '+t.MOTIVO_ANULACION);
 else if(!assigned.has(t.ID_TRASLADO)&&state.finanzasV2)a.append(ledgerButton('Corregir entrega',async()=>{const motivo=prompt('Motivo de anulación de esta entrega interna:');if(!motivo?.trim())return;if(confirm('¿Anular el registro de entrega por '+money(t.VALOR)+'? No mueve dinero real.'))await run(()=>save26('trasladoCaja',{id:t.ID_TRASLADO,anular:true,motivo:motivo.trim()}))}));
 }
}
function finReconcile(){const expected=cashByReceiver(pagosParaCorte()).transfers,v=el('reconcileActual').value,n=Number(v),ok=v!==''&&Number.isSafeInteger(n)&&n>=0;el('reconcileExpected').textContent=money(expected);el('reconcileDiff').textContent=ok?money(n-expected):'—';el('reconcileNote').textContent=!ok?'Escribe el total de transferencias del mismo corte.':n===expected?'Los totales coinciden.':n>expected?'Hay ingresos en el extracto aún no confirmados o de otro origen.':'Hay transferencias registradas que no coinciden con el extracto.'}
function finExpenseHistory(){const v=el('expenseHistoryCut').value,box=el('expenseHistory');box.replaceChildren();const rows=(state.gastos||[]).filter(g=>v==='all'||(v==='void'?!!g.ANULADO:!g.ANULADO&&(v==='open'?!g.CORTE:String(g.CORTE)===v))).slice().reverse();if(!rows.length)put(box,'p','No hay gastos para este filtro.');else put(box,'p','Total válido: '+money(finSum(rows.filter(g=>!g.ANULADO))));for(const g of rows){const a=put(box,'article','');detalleGasto(a,g);put(a,'small',g.ANULADO?'Anulado · '+g.ANULADO:g.CORTE?'Corte del '+fechaCO(g.CORTE):'Corte en curso')}}
function finReportData(data,period){const cuts=data.cortes||[],selected=period==='open'?[]:period==='all'?cuts:period.startsWith('m:')?cuts.filter(c=>String(c.LUNES_CIERRE).startsWith(period.slice(2))):period.startsWith('y:')?cuts.filter(c=>String(c.LUNES_CIERRE).startsWith(period.slice(2))):cuts.filter(c=>String(c.LUNES_CIERRE)===period);
 if(period==='open'){const used=new Set(cuts.flatMap(c=>String(c.PAGOS_INCLUIDOS||'').split(',').map(s=>s.trim()).filter(Boolean))),seen=new Set();const payments=(data.pagos||[]).filter(p=>{const id=String(p.ID_PAGO||'').trim();if(p.ESTADO!=='CONFIRMADO'||!id||used.has(id)||seen.has(id))return false;seen.add(id);return true});const expenses=(data.gastos||[]).filter(g=>!g.ANULADO&&!g.CORTE&&g.FECHA<=data.hoy);return {selected,payments,expense:finSum(expenses),income:finSum(payments),alejandra:0,result:finSum(payments)-finSum(expenses),provisional:true}}
 const ids=new Set(selected.flatMap(c=>String(c.PAGOS_INCLUIDOS||'').split(',').map(s=>s.trim()).filter(Boolean))),seen=new Set(),payments=(data.pagos||[]).filter(p=>{const id=String(p.ID_PAGO||'').trim();if(!ids.has(id)||seen.has(id)||p.ESTADO!=='CONFIRMADO')return false;seen.add(id);return true});
 return {selected,payments,income:finSum(selected,'INGRESOS_CONFIRMADOS'),expense:finSum(selected,'OTROS_GASTOS'),alejandra:finSum(selected,'PAGO_ALEJANDRA'),result:finSum(selected,'UTILIDAD_REPARTIBLE'),provisional:false}
}
function finTable(box,heads,rows){const wrap=put(box,'div','');wrap.className='fin-table-wrap';const t=put(wrap,'table','');t.className='fin-table';const th=put(put(t,'thead',''),'tr','');heads.forEach(x=>put(th,'th',x));const body=put(t,'tbody','');for(const row of rows){const tr=put(body,'tr','');row.forEach(v=>put(tr,'td',String(v??'')))}}
function finReport(){const period=el('reportPeriod').value,d=finReportData(state,period),box=el('reportBody');box.replaceChildren();put(box,'h3',el('reportPeriod').selectedOptions[0]?.textContent||'Informe');const grid=put(box,'div','');grid.className='fin-grid';finMetric(grid,'Ingresos confirmados',money(d.income));finMetric(grid,'Otros gastos',money(d.expense));finMetric(grid,d.provisional?'Resultado antes de Alejandra':'Utilidad repartible',money(d.result));if(!d.provisional)finMetric(grid,'Asignado a Alejandra',money(d.alejandra));if(!d.provisional&&finSum(d.payments)!==d.income)finWarning(box,'El detalle de pagos no coincide con el total aprobado de los cortes seleccionados. Se conservan los importes oficiales.');
 const concepts=new Map();for(const p of d.payments){const c=state.cargos.find(c=>c.ID_CARGO===p.ID_CARGO),k=labels[c?.CONCEPTO]||c?.CONCEPTO||'Sin concepto';concepts.set(k,(concepts.get(k)||0)+finNum(p.VALOR))}put(box,'h3','Ingresos por concepto');const bars=put(box,'div','');bars.className='fin-bars';const max=Math.max(1,...concepts.values());for(const [name,total] of [...concepts].sort((a,b)=>b[1]-a[1])){const row=put(bars,'div','');row.className='fin-bar';put(row,'strong',name+' · '+money(total));const track=put(row,'div','');track.className='fin-bar-track';const fill=put(track,'div','');fill.className='fin-bar-fill';fill.style.width=Math.max(0,Math.min(100,total/max*100))+'%'}if(!concepts.size)put(bars,'p','Sin pagos en el periodo.');
 const heads=['Corte','Ingresos','Gastos','Alejandra','Resultado'];finReportRows=[heads];if(d.provisional){finReportRows.push(['En curso',d.income,d.expense,'No deducido',d.result])}else for(const c of d.selected)finReportRows.push([c.LUNES_CIERRE,finNum(c.INGRESOS_CONFIRMADOS),finNum(c.OTROS_GASTOS),finNum(c.PAGO_ALEJANDRA),finNum(c.UTILIDAD_REPARTIBLE)]);
 if(d.selected.length){put(box,'h3','Cortes aprobados');finTable(box,heads,d.selected.map(c=>[fechaCO(c.LUNES_CIERRE),money(c.INGRESOS_CONFIRMADOS),money(c.OTROS_GASTOS),money(c.PAGO_ALEJANDRA),money(c.UTILIDAD_REPARTIBLE)]));put(box,'h3','Distribución y entregas');const names={DAVID:'David',CARLITOS:'Carlitos',COY:'Coy',DANIEL:'Daniel',PAGO_ALEJANDRA:'Alejandra'};const rows=[];finReportRows.push([],['Beneficiario','Asignado COP','Entregado COP','Por entregar COP']);for(const [key,name] of Object.entries(names)){let due=0,paid=0;for(const c of d.selected){due+=finNum(c[key]);const last=state.entregas.filter(e=>e.LUNES_CIERRE===c.LUNES_CIERRE&&e.BENEFICIARIO===key).at(-1);paid+=finNum(last?.TOTAL_ENTREGADO)}rows.push([name,money(due),money(paid),money(due-paid)]);finReportRows.push([name,due,paid,due-paid])}finTable(box,['Beneficiario','Asignado','Entregado','Por entregar'],rows)}
 const audit=d.payments.filter(p=>p.CONFIRMADO_POR);const admins=new Map();for(const p of audit){const key=p.CONFIRMADO_POR,old=admins.get(key)||{n:0,amount:0};old.n++;old.amount+=finNum(p.VALOR);admins.set(key,old)}finReportRows.push([],['Administrador','Pagos','Valor confirmado COP'],...[...admins].map(([id,r])=>[finStaffName(id),r.n,r.amount]));put(box,'h3','Confirmaciones por administrador');finTable(box,['Administrador','Pagos','Valor'],[...admins].map(([id,r])=>[finStaffName(id),r.n,money(r.amount)]));if(d.payments.some(p=>!p.CONFIRMADO_POR))put(box,'small','Algunos registros anteriores no identifican al confirmador.');
 finReportDetails(box,d);
}
function finReportDetails(box,d){
 const cash=cashByReceiver(d.payments);
 const grid=put(box,'div','');grid.className='fin-grid';
 finMetric(grid,'Pagos confirmados',String(d.payments.length));
 finMetric(grid,'Efectivo recibido',money(cash.cash));finMetric(grid,'Transferencias',money(cash.transfers));
 if(cash.other)finMetric(grid,'Otros medios',money(cash.other));
 const section=(title,heads,rows,display=rows)=>{put(box,'h3',title);finReportRows.push([],heads,...rows);if(rows.length)finTable(box,heads,display);else put(box,'p','Sin registros para este periodo.')};
 const cutSet=new Set(d.selected.map(c=>String(c.LUNES_CIERRE)));
 const assigned=new Set(d.selected.flatMap(c=>String(c.TRASLADOS_INCLUIDOS||'').split(',').map(x=>x.trim()).filter(Boolean)));
 const moves=d.provisional?finOpenTransfers(state):(state.traslados||[]).filter(t=>t.ESTADO==='REGISTRADO'&&assigned.has(String(t.ID_TRASLADO)));
 const cashRows=finCashMap(d.payments,moves).map(r=>[finStaffName(r.id==='__missing__'?'':r.id),r.received,r.incoming,r.outgoing,r.balance]);
 section(d.provisional?'Efectivo por responsable · movimientos del corte en curso':'Efectivo por responsable · movimientos de los cortes seleccionados',['Responsable','Recibió de pilotos','Recibió entregas','Entregó','Neto registrado'],cashRows,cashRows.map(r=>[r[0],...r.slice(1).map(money)]));
 put(box,'small','El neto es el efectivo según los movimientos registrados, no un arqueo físico de caja.');
 const selectedIds=new Set(d.payments.map(p=>String(p.ID_PAGO)));
 const ledger=buildPaymentLedger(state).rows.filter(r=>selectedIds.has(String(r.id))&&r.p.ESTADO==='CONFIRMADO');
 put(box,'h3','Detalle de ingresos y comprobantes');
 finReportRows.push([],['ID pago','Piloto','Nombre','Concepto','Valor COP','Medio','Recibió','Confirmó','Fecha de confirmación','Corte','Comprobante']);
 if(!ledger.length)put(box,'p','No hay pagos individuales para este periodo.');
 for(const r of ledger){
  const date=r.p.FECHA_HORA_CONFIRMACION||r.p.FECHA_CONFIRMACION||'',cut=r.cut==='open'?'En curso':r.cut.slice(4);
  finReportRows.push([r.id,r.code,r.name,labels[r.concept]||r.concept,r.amount,r.medium,r.receiverName,r.verifierName,date,cut,r.receipt?'Adjunto':'No adjunto']);
  const article=put(box,'article','');article.className='report-movement';
  put(article,'strong',(r.name? r.name+' · ':'')+r.code+' · '+money(r.amount));
  put(article,'p',(labels[r.concept]||r.concept||'Sin concepto')+' · '+r.medium+' · '+(date?fechaCO(date):'Sin fecha'));
  put(article,'small','Confirmó: '+r.verifierName+(r.medium==='EFECTIVO'?' · Recibió: '+r.receiverName:'')+' · '+(cut==='En curso'?cut:'Corte '+fechaCO(cut)));
  if(r.receipt)article.append(ledgerButton('Ver comprobante',()=>showReceipt(r.p)));else put(article,'small','Sin comprobante adjunto');
 }
 const expenses=(state.gastos||[]).filter(g=>!g.ANULADO&&(d.provisional?!g.CORTE&&g.FECHA<=state.hoy:cutSet.has(String(g.CORTE))));
 put(box,'h3','Detalle de gastos');
 finReportRows.push([],['Fecha','Motivo','Categoría','Valor COP','Registró','Corte','Comprobante']);
 if(!expenses.length)put(box,'p','No hay gastos individuales para este periodo.');
 for(const g of expenses){
  finReportRows.push([g.FECHA,g.MOTIVO,g.CATEGORIA,finNum(g.VALOR),finStaffName(g.REGISTRADO_POR),g.CORTE||'En curso',g.DRIVE_FILE_ID?'Adjunto':'No adjunto']);
  const article=put(box,'article','');article.className='report-movement';detalleGasto(article,g);
 }
 if(finSum(expenses)!==d.expense)finWarning(box,'El detalle de gastos no coincide con el total oficial. Se conserva el valor del informe aprobado.');
 const moveRows=moves.map(t=>[fechaCO(t.FECHA_HORA),finStaffName(t.ORIGEN),finStaffName(t.DESTINO),finNum(t.VALOR),t.MOTIVO||'',finStaffName(t.REGISTRADO_POR)]);
 section('Entregas internas de efectivo',['Fecha','Entrega','Recibe','Valor COP','Motivo','Registró'],moveRows,moveRows.map(r=>[...r.slice(0,3),money(r[3]),...r.slice(4)]));
}
function finCsv(name,rows){const field=v=>{let s=String(v??'');if(typeof v!=='number'&&/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};const data='\uFEFF'+rows.map(r=>r.map(field).join(';')).join('\r\n');const url=URL.createObjectURL(new Blob([data],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function financeRefresh(){el('manualJump').hidden=!state.finanzasV2;finSummary();finManualRefresh();finCashRefresh();finOptions(el('expenseHistoryCut'),finCutOptions(true));finExpenseHistory();const days=state.cortes.map(c=>String(c.LUNES_CIERRE));const months=[...new Set(days.map(s=>s.slice(0,7)))].sort().reverse(),years=[...new Set(days.map(s=>s.slice(0,4)))].sort().reverse();finOptions(el('reportPeriod'),[['open','Corte en curso (provisional)'],['all','Todos los cortes aprobados'],...months.map(m=>['m:'+m,'Mes '+m]),...years.map(y=>['y:'+y,'Año '+y]),...days.slice().reverse().map(d=>[d,'Corte del '+fechaCO(d)])]);finReport();finNavigate(finPage,false)}
if(el('financeSummary')){
 document.querySelectorAll('[data-fin]').forEach(b=>b.onclick=()=>finNavigate(b.dataset.fin));
 el('finRefresh').onclick=()=>run(refresh);el('manualJump').onclick=()=>el('manualPayment').scrollIntoView({block:'start',behavior:'smooth'});
 el('cashHistoryCut').onchange=finCashHistory;el('expenseHistoryCut').onchange=finExpenseHistory;el('reportPeriod').onchange=finReport;el('reconcileActual').oninput=finReconcile;
 el('reportCsv').onclick=()=>finCsv('FUSAYA-informe-contable.csv',finReportRows);el('reportPrint').onclick=()=>{document.body.classList.add('fin-print');try{window.print()}finally{document.body.classList.remove('fin-print')}};
 el('ledgerCsv').onclick=()=>{const rows=filterPaymentLedger(ledgerIndex,{cut:el('ledgerCut').value,admin:el('ledgerAdmin').value,medium:el('ledgerMedium').value,q:el('ledgerSearch').value});finCsv('FUSAYA-pagos.csv',[['ID','Piloto','Concepto','Valor COP','Estado','Medio','Receptor','Confirmó','Confirmación','Corte','Anuló','Motivo anulación'],...rows.map(r=>[r.id,r.code,labels[r.concept]||r.concept,r.amount,r.p.ESTADO,r.medium,r.receiverName,r.verifierName,r.p.FECHA_HORA_CONFIRMACION||r.p.FECHA_CONFIRMACION,r.cut,r.p.ANULADO_POR,r.p.MOTIVO_ANULACION])])};
 const f=el('manualPayForm');f.oninput=()=>{delete f.dataset.key};f.elements.pilot.onchange=finManualCharges;f.elements.charge.onchange=finManualAmount;f.elements.medium.onchange=finManualAmount;
 f.onsubmit=e=>{e.preventDefault();if(finBusy||!state.finanzasV2)return;const c=finEligibleCharges().find(c=>c.ID_CARGO===f.elements.charge.value&&c.CODIGO_PILOTO===f.elements.pilot.value);if(!c)return alert('Actualiza el cobro.');const medio=f.elements.medium.value,receptor=f.elements.receiver.value,file=f.elements.photo.files[0];if(medio==='TRANSFERENCIA'&&!file)return alert('Adjunta el comprobante.');if(medio==='EFECTIVO'&&!receptor)return alert('Selecciona el receptor.');if(!confirm('¿Registrar '+money(c.SALDO)+' de '+c.CODIGO_PILOTO+' para verificar? No cuenta como ingreso hasta confirmarlo.'))return;const id=f.dataset.key||('mp'+crypto.randomUUID());f.dataset.key=id;finBusy=true;finManualAmount();run(async()=>{const image=medio==='TRANSFERENCIA'?await finFile(file):'';await request('pagoManual',{id,cargo:c.ID_CARGO,codigo:c.CODIGO_PILOTO,valor:Number(c.SALDO),medio,receptor,image},session);f.reset();delete f.dataset.key;el('manualStatus').textContent='Pago registrado. Revísalo en Pagos por verificar.';await refresh()}).finally(()=>{finBusy=false;finManualAmount()})};
 const t=el('cashTransfer');t.oninput=()=>{delete t.dataset.key};t.onsubmit=e=>{e.preventDefault();if(finBusy||!state.finanzasV2)return;const origen=t.elements.from.value,destino=t.elements.to.value,valor=Number(t.elements.amount.value),motivo=t.elements.reason.value.trim();if(!origen||!destino||origen===destino||!Number.isSafeInteger(valor)||valor<=0||!motivo)return alert('Revisa los administradores, el importe y la referencia.');if(!confirm('¿Registrar entrega ya realizada de '+money(valor)+' de '+finStaffName(origen)+' a '+finStaffName(destino)+'? No suma ingresos.'))return;const id=t.dataset.key||('tx'+crypto.randomUUID());t.dataset.key=id;finBusy=true;t.querySelector('button').disabled=true;run(()=>save26('trasladoCaja',{id,origen,destino,valor,motivo},()=>{t.reset();delete t.dataset.key;el('cashStatus').textContent='Entrega registrada.'})).finally(()=>{finBusy=false;t.querySelector('button').disabled=false})};
}
