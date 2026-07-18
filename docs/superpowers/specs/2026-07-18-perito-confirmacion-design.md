# Confirmación de colaboración del Perito

Fecha: 2026-07-18
Estado: aprobado (pendiente de plan)

## Contexto

Amplía el sub-proyecto 3 (Usuarios Perito). Hoy la colaboración empresa/técnico↔perito
es añadido directo (sin estado): cualquier técnico/empresa que conozca el email de un
perito lo vincula y puede asignarle reparaciones al momento; el perito solo ve las
reparaciones asignadas, sin saber quién se las asignó.

Pau quiere:
- Que el **creador** del perito (quien da de alta la cuenta) quede **auto-confirmado**
  y pueda asignarle al momento (como ahora).
- Que una **empresa/técnico ADICIONAL** (que añade un perito ya existente) tenga que
  ser **confirmada por el perito** antes de poder asignarle/verle.
- Que el perito vea el **nombre comercial** de la empresa: en la solicitud de
  colaboración, en una lista de empresas colaboradoras, y en cada reparación asignada.

## Modelo actual reutilizable

- `colaboraciones_perito {id, invitador_id, perito_usuario_id, created_at, unique(invitador_id, perito_usuario_id)}` (0079). Sin estado.
- Edge Function `invitar-perito` (0079/sub-proyecto 3): si el email ya es perito → crea la colaboración; si no → crea cuenta rol perito con contraseña temporal + `must_change_password` + colaboración. Usa `crearColaboracion(peritoId)` (upsert idempotente).
- RPC `listar_peritos_disponibles(p_colaboradora)` (0079): peritos de `auth.uid()` ∪ (colaboradora confirmada) los de esa colaboradora. Alimenta el desplegable.
- RPC `mis_reparaciones_perito()` (0079): reparaciones del perito con datos reducidos.
- Pantalla `MisPeritajes.tsx`: lista sus reparaciones, edita estado de peritaje.
- Patrón de confirmación de referencia: `colaboraciones` técnico↔empresa (0025) con `estado in ('pendiente','confirmada','rechazada')` y `solicitar_colaociacion` que en re-solicitud pone `pendiente` si estaba `rechazada`.
- Resolución de "nombre comercial" con fallback: patrón `coalesce(nullif(trim(nombre_comercial),''), nullif(trim(nombre_fiscal),''), nullif(trim(raw_user_meta_data->>'nombre'),''), email)`.

## Decisiones de Pau

1. Creador del perito: **auto-confirmado**. Empresas/técnicos adicionales: **pendientes hasta que el perito confirme**.
2. La empresa solo puede asignar/ver peritos con colaboración **confirmada**.
3. El perito ve el **nombre comercial** del colaborador: en la solicitud, en una lista de empresas colaboradoras, y en cada reparación.

## Diseño

### Migración 0080

- `alter table public.colaboraciones_perito add column estado text not null default 'pendiente' check (estado in ('pendiente','confirmada','rechazada'))`.
- Las filas existentes (creadas en el sub-proyecto 3) quedan `'pendiente'` por el default; migrar las ya existentes a `'confirmada'` para no romper lo verificado (`update ... set estado='confirmada'` de las filas actuales) — o, como es prod recién estrenada, dejarlas y reconfirmar. Decisión: `update public.colaboraciones_perito set estado='confirmada'` para las filas ya creadas (todas son del creador en las pruebas). El plan incluirá este backfill.
- `listar_peritos_disponibles`: añadir `and cp.estado = 'confirmada'` a las dos ramas (mías y de la colaboradora).
- RPC nueva `mis_solicitudes_perito()` `SECURITY DEFINER`: devuelve `{colaboracion_id, invitador_nombre}` de `colaboraciones_perito` donde `perito_usuario_id = auth.uid()` y `estado = 'pendiente'`. `invitador_nombre` = nombre comercial con fallback.
- RPC nueva `mis_empresas_colaboradoras_perito()` `SECURITY DEFINER`: devuelve `{invitador_id, nombre}` de las colaboraciones `confirmada` del perito (nombre comercial con fallback).
- RPC nueva `perito_responder_solicitud(p_colaboracion uuid, p_aceptar boolean)` `SECURITY DEFINER`: si la colaboración tiene `perito_usuario_id = auth.uid()` y `estado='pendiente'`, la pone `confirmada` (aceptar) o `rechazada` (denegar).
- `mis_reparaciones_perito`: añadir a la salida `empresa_nombre` = nombre comercial (con fallback) de `reparaciones.creado_por` (la empresa/técnico que creó/asignó la reparación).
- `grant execute` a `authenticated` en las nuevas; `notify pgrst, 'reload schema'`.

Sin recursión RLS: todo por funciones `SECURITY DEFINER`.

### Edge Function `invitar-perito`

- `crearColaboracion(peritoId, estado)`: upsert `{invitador_id: caller, perito_usuario_id: peritoId, estado}` con `onConflict (invitador_id, perito_usuario_id)`; si ya existía y estaba `rechazada`, actualizar a `pendiente` (re-solicitud), como `solicitar_colaboracion`.
- Perito **nuevo** (rama createUser): `crearColaboracion(nuevoId, 'confirmada')` (creador auto-confirmado). Respuesta `{estado:'creado', email, password_temporal}` (igual que ahora).
- Perito **existente** (rama existente rol perito): `crearColaboracion(existente.id, 'pendiente')`. Respuesta `{estado:'solicitado'}` (antes `'colaborando'`).

### Frontend

- `SelectorPerito`:
  - El desplegable ya solo lista confirmados (RPC filtrada).
  - Al añadir: si respuesta `creado` → muestra credenciales (como ahora). Si `solicitado` → muestra aviso "Solicitud enviada. El perito debe confirmar la colaboración para poder asignarle reparaciones." y NO intenta seleccionarlo (aún no confirmado, no está en la lista).
- `MisPeritajes.tsx`:
  - Nueva sección **"Solicitudes de colaboración"** (arriba): `mis_solicitudes_perito()`. Por solicitud: "[nombre comercial] quiere colaborar contigo" + botones **Aceptar** / **Denegar** (llaman `perito_responder_solicitud`). Al responder, refresca solicitudes, empresas y reparaciones.
  - Nueva sección **"Empresas colaboradoras"**: `mis_empresas_colaboradoras_perito()`, lista de nombres comerciales.
  - En cada reparación, mostrar el **nombre comercial** de la empresa que la asignó (`empresa_nombre` de `mis_reparaciones_perito`).

## Fuera de alcance (YAGNI)

- Que el perito pueda cancelar una colaboración ya confirmada (solo acepta/deniega pendientes).
- Reasignación/limpieza de reparaciones si el perito deniega después (las asignaciones solo ocurren tras confirmar; denegar una pendiente no deja asignaciones huérfanas).
- Notificaciones por email de la solicitud.

## Limitaciones conocidas

- Si una empresa adicional deniega/pendiente, sus reparaciones no se le pueden asignar al perito (correcto). El creador nunca queda bloqueado (auto-confirmado).
- Enumeración por email se mantiene igual (hay que conocer el email exacto); ahora además el perito filtra por confirmación, lo que reduce el impacto.

## Superficie a verificar

- Migración: `listar_peritos_disponibles` solo devuelve confirmados; backfill dejó los existentes en `confirmada`.
- Edge Function: perito nuevo → colaboración `confirmada` (creador asigna al momento); empresa adicional sobre perito existente → colaboración `pendiente`, respuesta `solicitado`.
- Perito: en `/mis-peritajes` ve la solicitud con el nombre comercial de la empresa adicional; Aceptar → esa empresa ya puede asignarle (aparece en su `listar_peritos_disponibles`); la reparación asignada muestra el nombre comercial; la lista de empresas colaboradoras muestra los confirmados. Denegar → la empresa sigue sin poder asignar.
- Aislamiento: un perito no ve solicitudes ni reparaciones de otros.
