-- Base operativa privada de FUSAYA. No se conecta a las apps hasta validar la migración.
create schema fusaya_operacion;
revoke all on schema fusaya_operacion from public, anon, authenticated;
alter default privileges in schema fusaya_operacion revoke all on tables from public, anon, authenticated;
create table fusaya_operacion.administradores (
 email text primary key, nombre text not null, rol text not null, activo boolean not null default true,
 recibe_efectivo boolean not null default false, auth_id uuid unique references auth.users(id),
 check(email=lower(email))
);
create table fusaya_operacion.pilotos (
 codigo text primary key, numero text, alias text not null, nombres text, apellidos text, whatsapp text,
 estado text not null, fecha_ingreso date, ficha jsonb not null default '{}', auth_id uuid unique references auth.users(id),
 actualizado_en timestamptz not null default now(), check(jsonb_typeof(ficha)='object')
);
-- No UNIQUE en WhatsApp antes de reconciliar números duplicados de la base histórica.
create index pilotos_whatsapp_idx on fusaya_operacion.pilotos(whatsapp);
create table fusaya_operacion.cargos (
 id text primary key, piloto text not null references fusaya_operacion.pilotos(codigo),
 concepto text not null, periodo_lunes date, fecha_cargo date not null, valor bigint not null check(valor>=0),
 descuento bigint not null default 0 check(descuento>=0), total_pagado bigint not null default 0 check(total_pagado>=0),
 saldo bigint not null check(saldo>=0), estado text not null, cubierto_por_reingreso text references fusaya_operacion.cargos(id) deferrable initially deferred,
 referencia jsonb not null default '{}', check(descuento<=valor)
);
create index cargos_piloto_fecha_idx on fusaya_operacion.cargos(piloto,fecha_cargo desc);
create index cargos_periodo_estado_idx on fusaya_operacion.cargos(periodo_lunes,estado);
create index cargos_reingreso_idx on fusaya_operacion.cargos(cubierto_por_reingreso);
create table fusaya_operacion.pagos (
 id text primary key, cargo text not null references fusaya_operacion.cargos(id), piloto text not null references fusaya_operacion.pilotos(codigo),
 valor bigint not null check(valor>0), medio text not null, estado text not null, fecha_reporte date not null,
 admin_receptor text references fusaya_operacion.administradores(email), confirmado_por text references fusaya_operacion.administradores(email),
 confirmado_en timestamptz, anulado_por text references fusaya_operacion.administradores(email), anulado_en timestamptz,
 motivo_anulacion text, origen text, comprobante_storage text, datos_historicos jsonb not null default '{}'
);
create index pagos_cargo_idx on fusaya_operacion.pagos(cargo);
create index pagos_piloto_fecha_idx on fusaya_operacion.pagos(piloto,fecha_reporte desc);
create index pagos_estado_fecha_idx on fusaya_operacion.pagos(estado,fecha_reporte desc);
create index pagos_receptor_idx on fusaya_operacion.pagos(admin_receptor);
create index pagos_confirmado_idx on fusaya_operacion.pagos(confirmado_por);
create index pagos_anulado_idx on fusaya_operacion.pagos(anulado_por);
create table fusaya_operacion.cortes (
 periodo date primary key, estado text not null default 'BORRADOR' check(estado in ('BORRADOR','APROBADO')),
 aprobado_en timestamptz, aprobado_por text references fusaya_operacion.administradores(email),
 ingresos bigint not null default 0, gastos bigint not null default 0, utilidad bigint not null default 0,
 resumen jsonb not null default '{}', check(estado<>'APROBADO' or (aprobado_en is not null and aprobado_por is not null))
);
create index cortes_admin_idx on fusaya_operacion.cortes(aprobado_por);
create table fusaya_operacion.corte_pagos (
 corte date not null references fusaya_operacion.cortes(periodo),
 pago text not null unique references fusaya_operacion.pagos(id), primary key(corte,pago)
);
create table fusaya_operacion.descuentos (
 id text primary key, piloto text not null references fusaya_operacion.pilotos(codigo),
 cargo text references fusaya_operacion.cargos(id), fecha date not null, valor bigint not null check(valor>0),
 remanente bigint not null default 0 check(remanente>=0 and remanente<=valor), estado text not null,
 referencia text, datos_historicos jsonb not null default '{}'
);
create index descuentos_piloto_idx on fusaya_operacion.descuentos(piloto,fecha desc);
create index descuentos_cargo_idx on fusaya_operacion.descuentos(cargo);
create table fusaya_operacion.sanciones (
 id text primary key, piloto text not null references fusaya_operacion.pilotos(codigo), cargo text references fusaya_operacion.cargos(id),
 tipo text not null, fecha date not null, valor bigint not null check(valor>=0), estado text not null,
 datos_historicos jsonb not null default '{}'
);
create index sanciones_piloto_idx on fusaya_operacion.sanciones(piloto,fecha desc);
create index sanciones_cargo_idx on fusaya_operacion.sanciones(cargo);
create table fusaya_operacion.documentos (
 id text primary key, piloto text not null references fusaya_operacion.pilotos(codigo), tipo text not null,
 nombre text not null, ruta_storage text, vencimiento date, vigente boolean not null default true,
 cargado_en timestamptz, revision text not null default 'PENDIENTE', datos_historicos jsonb not null default '{}'
);
create index documentos_piloto_idx on fusaya_operacion.documentos(piloto,tipo);
create index documentos_vencimiento_idx on fusaya_operacion.documentos(vencimiento) where vigente;
create table fusaya_operacion.solicitudes (
 id text primary key, piloto text not null references fusaya_operacion.pilotos(codigo),
 tipo text not null, estado text not null, creado_en timestamptz not null default now(),
 detalle jsonb not null default '{}', revisado_por text references fusaya_operacion.administradores(email), revisado_en timestamptz
);
create index solicitudes_piloto_idx on fusaya_operacion.solicitudes(piloto,creado_en desc);
create index solicitudes_estado_idx on fusaya_operacion.solicitudes(estado,creado_en);
create index solicitudes_revisor_idx on fusaya_operacion.solicitudes(revisado_por);
create table fusaya_operacion.terminos (
 piloto text not null references fusaya_operacion.pilotos(codigo), version text not null,
 aceptado_en timestamptz, exento boolean not null default false, primary key(piloto,version),
 check((exento and aceptado_en is null) or (not exento and aceptado_en is not null))
);
create table fusaya_operacion.movimientos_caja (
 id text primary key, tipo text not null, corte date references fusaya_operacion.cortes(periodo),
 fecha_hora timestamptz not null, valor bigint not null check(valor>0), origen text, destino text,
 estado text not null, comprobante_storage text, datos_historicos jsonb not null default '{}'
);
create index movimientos_corte_idx on fusaya_operacion.movimientos_caja(corte);
create index movimientos_fecha_idx on fusaya_operacion.movimientos_caja(fecha_hora desc);
create table fusaya_operacion.auditoria (
 id bigint generated always as identity primary key, fecha timestamptz not null default now(),
 actor text, accion text not null, entidad text not null, identificador text not null, detalle jsonb not null default '{}'
);
create index auditoria_entidad_idx on fusaya_operacion.auditoria(entidad,identificador,fecha desc);
-- Integridad de pagos: el cargo y el piloto deben corresponder.
create function fusaya_operacion.verificar_pago() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from fusaya_operacion.cargos c where c.id=new.cargo and c.piloto=new.piloto) then raise exception 'El pago no corresponde al piloto del cargo'; end if;
 return new;
end $$;
create trigger verificar_pago before insert or update on fusaya_operacion.pagos for each row execute function fusaya_operacion.verificar_pago();
-- Protege cortes aprobados y sus pagos vinculados. La aplicación debe cerrar cortes en una transacción.
create function fusaya_operacion.proteger_corte() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.estado='APROBADO' then raise exception 'El corte aprobado es inmutable'; end if;
 if tg_op='DELETE' then return old; end if; return new;
end $$;
create trigger proteger_corte before update or delete on fusaya_operacion.cortes for each row execute function fusaya_operacion.proteger_corte();
create function fusaya_operacion.proteger_vinculo_corte() returns trigger language plpgsql security invoker set search_path='' as $$
declare c date;
begin
 if tg_op<>'INSERT' then
  select periodo into c from fusaya_operacion.cortes where periodo=old.corte and estado='APROBADO';
  if found then raise exception 'El vínculo pertenece a un corte aprobado'; end if;
 end if;
 if tg_op<>'DELETE' then
  select periodo into c from fusaya_operacion.cortes where periodo=new.corte and estado='APROBADO';
  if found then raise exception 'El corte ya está aprobado'; end if;
  if not exists(select 1 from fusaya_operacion.pagos where id=new.pago and estado='CONFIRMADO') then raise exception 'Solo pagos confirmados pueden integrar un corte'; end if;
  return new;
 end if; return old;
end $$;
create trigger proteger_vinculo before insert or update or delete on fusaya_operacion.corte_pagos for each row execute function fusaya_operacion.proteger_vinculo_corte();
create function fusaya_operacion.proteger_pago_cerrado() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if exists(select 1 from fusaya_operacion.corte_pagos cp join fusaya_operacion.cortes c on c.periodo=cp.corte where cp.pago=old.id and c.estado='APROBADO') then raise exception 'Pago incluido en corte aprobado'; end if;
 if tg_op='DELETE' then return old;end if;return new;
end $$;
create trigger proteger_pago_cerrado before update or delete on fusaya_operacion.pagos for each row execute function fusaya_operacion.proteger_pago_cerrado();
create view fusaya_operacion.saldos_piloto with (security_invoker=true) as
select p.codigo, coalesce(sum(c.saldo) filter(where c.estado='ABIERTO'),0) as pendiente,
 count(c.id) filter(where c.estado='ABIERTO') as cobros_abiertos
from fusaya_operacion.pilotos p left join fusaya_operacion.cargos c on c.piloto=p.codigo group by p.codigo;
do $$ declare t record;begin
 for t in select tablename from pg_tables where schemaname='fusaya_operacion' loop
  execute format('alter table fusaya_operacion.%I enable row level security',t.tablename);
 end loop;
end $$;
revoke all on all tables in schema fusaya_operacion from public, anon, authenticated;
revoke all on all sequences in schema fusaya_operacion from public, anon, authenticated;
revoke all on all functions in schema fusaya_operacion from public, anon, authenticated;
