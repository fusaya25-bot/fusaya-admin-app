-- FUSAYA: staging privado para conciliar la operación existente (29-12-2026).
-- NO ejecutar en un proyecto nacional compartido ni activar como backend en producción.
-- Sheets sigue siendo la fuente oficial hasta validar y aprobar el cambio.
begin;
create schema if not exists fusaya_migracion;
revoke all on schema fusaya_migracion from public, anon, authenticated;
alter default privileges in schema fusaya_migracion revoke all on tables from public, anon, authenticated;
create table if not exists fusaya_migracion.lotes (
 id uuid primary key default gen_random_uuid(), origen text not null, creado_en timestamptz not null default now(),
 estado text not null default 'BORRADOR' check (estado in ('BORRADOR','VALIDADO','RECHAZADO')),
 manifiesto jsonb not null default '{}'::jsonb, observaciones text
);
create table if not exists fusaya_migracion.filas (
 lote uuid not null references fusaya_migracion.lotes(id), tabla text not null, fila_origen integer not null check (fila_origen > 0),
 clave_origen text not null, datos jsonb not null check (jsonb_typeof(datos)='object'),
 primary key(lote,tabla,fila_origen), check(length(clave_origen)>0)
);
create index if not exists filas_clave_idx on fusaya_migracion.filas(lote,tabla,clave_origen);
alter table fusaya_migracion.lotes enable row level security;
alter table fusaya_migracion.filas enable row level security;
revoke all on all tables in schema fusaya_migracion from public, anon, authenticated;
-- Vistas solo para el responsable de la migración: cuentan filas y detectan claves duplicadas.
create or replace view fusaya_migracion.conteos with (security_invoker=true) as
select lote,tabla,count(*) as registros,count(distinct clave_origen) as claves_distintas
from fusaya_migracion.filas group by lote,tabla;
create or replace view fusaya_migracion.duplicados with (security_invoker=true) as
select lote,tabla,clave_origen,count(*) as repeticiones from fusaya_migracion.filas
group by lote,tabla,clave_origen having count(*)>1;
revoke all on fusaya_migracion.conteos, fusaya_migracion.duplicados from public, anon, authenticated;
commit;
-- Proceso: 1) respaldo Sheets/Drive + inventario de columnas y pagos/cortes cerrados.
-- 2) exportar con lista de campos autorizados, SIN contraseñas, hashes, tokens, secretos,
--    enlaces privados de acceso, documentos de identidad ni comprobantes en este staging inicial.
-- 3) validar claves, referencias, estados, importes enteros COP, totales por corte/medio/receptor,
--    saldo por piloto, vínculos de reingreso, descuentos y traslados; cotejar contra fuente.
-- 4) diseñar tablas finales con FKs, transacciones idempotentes, RLS por rol, archivos privados,
--    auditoría de cambios y bloqueo de cortes aprobados. Migración de autenticación aparte.
-- 5) probar réplica con datos ficticios y luego lote piloto de datos autorizados.
-- 6) solo con reconciliación exacta, respaldo y plan de reversión, aprobar cambio de fuente.
