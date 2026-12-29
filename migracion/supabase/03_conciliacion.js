/* Validador de conciliación FUSAYA. Solo lectura: no escribe en Sheets ni Supabase.
  Entrada: objetos de filas ya leídas; preservar cada posición A1 con cabeceras.
  No incluir contraseñas, tokens, documentos ni comprobantes. */
function filasConCabecera(matrix) {
  if (!Array.isArray(matrix) || !Array.isArray(matrix[0])) throw Error('Falta cabecera');
  const keys=matrix[0].map(String);
  if (new Set(keys).size!==keys.length || keys.some(k=>!k)) throw Error('Cabecera inválida');
  return matrix.slice(1).filter(r=>r.some(v=>v!==''&&v!=null)).map(r=>Object.fromEntries(keys.map((k,i)=>[k,r[i]??''])));
}
function unirRangos(left,right){
  if(!left.length||!right.length||left.length!==right.length)throw Error('Los rangos no tienen las mismas filas');
  const w=left[0].length,u=right[0].length;
  return left.map((r,i)=>[...Array.from({length:w},(_,j)=>r[j]??''),...Array.from({length:u},(_,j)=>right[i][j]??'')]);
}
function conciliar(data){
  const errors=[],warn=[],trim=v=>String(v??'').trim(),idList=v=>trim(v).split(',').map(trim).filter(Boolean);
  const index=(rows,key,label)=>{const map=new Map();for(const r of rows){const id=trim(r[key]);if(!id||map.has(id))errors.push(label+': clave vacía o duplicada');else map.set(id,r)}return map};
  const amount=(value,label)=>{const n=Number(value);if(value===''||value==null||!Number.isSafeInteger(n)||n<0){errors.push(label+': importe inválido');return 0}return n};
  const total=(rows,key,label)=>rows.reduce((s,r)=>s+amount(r[key],label),0);
  const {pilotosFicha=[],pilotosContabilidad=[],cargos=[],pagos=[],cortes=[],gastos=[],creditos=[],documentos=[]}=data;
  const fp=index(pilotosFicha,'CODIGO','Ficha'),cp=index(pilotosContabilidad,'CODIGO','Contabilidad'),pilotos=new Set([...fp.keys(),...cp.keys()]);
  const cm=index(cargos,'ID_CARGO','Cargo'),pm=index(pagos,'ID_PAGO','Pago'),gm=index(gastos,'ID_GASTO','Gasto'),dm=index(creditos,'ID_CREDITO','Descuento');index(documentos,'ID_DOCUMENTO','Documento');index(cortes,'LUNES_CIERRE','Corte');
  for(const c of cargos){if(!pilotos.has(trim(c.CODIGO_PILOTO)))errors.push('Cargo sin piloto');for(const k of ['VALOR','CREDITO_TARJETA','TOTAL_PAGADO','SALDO'])amount(c[k],k);}
  for(const p of pagos){if(!cm.has(trim(p.ID_CARGO)))errors.push('Pago sin cargo');else if(trim(cm.get(trim(p.ID_CARGO)).CODIGO_PILOTO)!==trim(p.CODIGO_PILOTO))errors.push('Pago de piloto no correspondiente');if(!['CONFIRMADO','PENDIENTE','RECHAZADO','ANULADO'].includes(trim(p.ESTADO)))errors.push('Estado de pago desconocido');amount(p.VALOR,'Pago');}
  for(const d of documentos)if(!pilotos.has(trim(d.CODIGO_PILOTO)))errors.push('Documento sin piloto');
  const assigned=new Set(),assignedG=new Set(),assignedD=new Set(),results=[];
  function linked(value,map,seen,label){const rows=[];for(const id of idList(value)){if(seen.has(id))errors.push(label+': duplicado entre cortes');seen.add(id);if(!map.has(id))errors.push(label+': referencia no encontrada');else rows.push(map.get(id))}return rows}
  for(const c of cortes){
    const p=linked(c.PAGOS_INCLUIDOS,pm,assigned,'Pago'),g=linked(c.GASTOS_INCLUIDOS,gm,assignedG,'Gasto'),d=linked(c.CREDITOS_INCLUIDOS,dm,assignedD,'Crédito');
    if(p.some(x=>trim(x.ESTADO)!=='CONFIRMADO'))errors.push('Corte contiene pago no confirmado');
    const income=total(p,'VALOR','Ingreso'),expense=total(g,'VALOR','Gasto'),discount=total(d,'VALOR','Crédito');
    if(income!==Number(c.INGRESOS_CONFIRMADOS))errors.push('Ingreso de corte no coincide');
    if(expense!==Number(c.OTROS_GASTOS))errors.push('Gasto de corte no coincide');
    if(discount!==Number(c.DESCUENTO_TARJETAS||0))errors.push('Descuento de corte no coincide');
    const distribution=['DAVID','CARLITOS','COY','DANIEL','RESERVA_REDONDEO'].reduce((n,k)=>n+Number(c[k]||0),0);
    if(distribution!==Number(c.UTILIDAD_REPARTIBLE))errors.push('Reparto del corte no coincide');
    results.push({payments:p.length,income,expense,discount,distribution});
  }
  const open=pagos.filter(p=>trim(p.ESTADO)==='CONFIRMADO'&&!assigned.has(trim(p.ID_PAGO)));
  if([...cp.keys()].some(k=>!fp.has(k)))warn.push('Existen códigos contables históricos sin ficha: conservar como históricos, no generar cuentas nuevas automáticamente.');
  const openTotal=total(open,'VALOR','Pago abierto');
  return {ok:errors.length===0,errors,warnings:warn,counts:{pilotos:pilotos.size,fichas:fp.size,cargos:cargos.length,pagos:pagos.length,cortes:cortes.length,documentos:documentos.length},closed:results,open:{payments:open.length,total:openTotal}};
}
if(typeof module!=='undefined')module.exports={filasConCabecera,unirRangos,conciliar};
