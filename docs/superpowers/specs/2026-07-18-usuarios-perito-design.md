# Sub-proyecto 3 — Usuarios Perito

Fecha: 2026-07-18
Estado: aprobado (pendiente de plan de implementación)

## Contexto

Tercer sub-proyecto de la tanda usuarios/comisión. Un **perito** (rol ya existente
`perito`) es un evaluador externo que revisa una reparación y la marca como
**pendiente / aprobado / rechazado**. Reutiliza el patrón del usuario Cliente
(sub-proyecto 2): cuenta reducida, RLS por funciones `SECURITY DEFINER` (sin
policies recursivas), pantalla reducida al estilo `MisPresupuestos`. Diferencias:

- El perito se **elige en la ficha de reparación** (desplegable + "añadir perito"
  inline), no en el presupuesto.
- La cuenta se crea **al momento con contraseña temporal** (cambio forzado en el
  primer login), no con magic-link como el Cliente.
- Ve la misma pantalla reducida pero de **reparaciones** asignadas a él, y su único
  campo editable es el **estado de peritaje**.

## Modelo actual reutilizable (del sub-proyecto 2, Cliente)

- Rol `perito` ya en el enum `profiles_rol_check` (0015) y en `type Rol` (`src/lib/tipos.ts`).
- Patrón de invitación: Edge Function `supabase/functions/invitar-cliente/index.ts` (verifica rol llamante técnico/empresa; si el email ya existe → colaboración; si no → crea cuenta + enlaza + email). Usa `admin.auth.admin` (service role) y `buscar_usuario_por_email` (RPC solo service_role, 0074).
- Tabla de enlace `colaboraciones_cliente {invitador_id, cliente_usuario_id}` + RPC `listar_clientes_usuario` (0073).
- Pantalla reducida `src/pages/MisPresupuestos.tsx` (PDF vistaCliente, coche, observaciones, estatus editables) alimentada por RPCs `SECURITY DEFINER` `mis_presupuestos()`, `perfil_creador_de_presupuesto(uuid)`, y escritura por `cliente_cambiar_estatus(...)` (0076).
- `src/components/RutaProtegida.tsx` redirige el rol `cliente` a `/mis-presupuestos`.
- Helper `es_colaborador_confirmado(uuid)` `SECURITY DEFINER` (0077) para visibilidad cruzada con una empresa colaboradora confirmada.
- `reparaciones` ya tiene `empresa_colaboradora_id`, `presupuesto_id`, `vehiculo_id`, `observaciones`, y los snapshots de prueba (0078).

## Decisiones de Pau

1. **Credenciales del perito**: al añadir uno nuevo, la Edge Function crea la cuenta con contraseña temporal aleatoria, la **muestra en pantalla** (email + contraseña) para que el técnico se la pase, y **además** intenta enviar email si Auth está configurado. Cambio forzado en el primer login.
2. **Qué edita el perito**: solo el estado de peritaje con valores **pendiente / aprobado / rechazado**. No toca los estatus del cliente. Ve PDF, coche+fotos y observaciones en solo lectura.
3. **Alcance del desplegable de peritos**: lista los peritos que colaboran con el usuario (los haya creado él o ya existieran). Si la reparación es para una empresa colaboradora, incluye también los peritos que colaboran con esa empresa colaboradora (visibilidad cruzada vía colaboración confirmada).

## Diseño

Tres fases.

### Fase A — Modelo de datos + creación de cuentas de perito

**A.1 Migración 0079 (datos + RPCs)**

- `reparaciones.perito_usuario_id uuid references auth.users(id)`.
- `reparaciones.estado_peritaje text not null default 'pendiente' check (estado_peritaje in ('pendiente','aprobado','rechazado'))`.
- Tabla `colaboraciones_perito`:
  ```sql
  create table public.colaboraciones_perito (
    id uuid primary key default gen_random_uuid(),
    invitador_id uuid not null references auth.users(id) on delete cascade,
    perito_usuario_id uuid not null references auth.users(id) on delete cascade,
    created_at timestamptz not null default now(),
    unique (invitador_id, perito_usuario_id)
  );
  ```
  RLS: SELECT/INSERT/DELETE donde `invitador_id = auth.uid()` (+ admin). El perito no necesita leerla.
- RPC `listar_peritos_disponibles(p_colaboradora uuid default null)` `SECURITY DEFINER`: devuelve `{perito_usuario_id, nombre, email}` de los peritos con `invitador_id = auth.uid()`, y si `p_colaboradora` viene y `es_colaborador_confirmado(p_colaboradora)`, también los de `invitador_id = p_colaboradora`. Nombre/email desde `auth.users`/`profiles` (por eso `SECURITY DEFINER`).
- RPC `mis_reparaciones_perito()` `SECURITY DEFINER`: reparaciones con `perito_usuario_id = auth.uid()`, con datos reducidos (join vehículo + presupuesto) — misma forma que `mis_presupuestos()` pero para el perito, incluyendo `estado_peritaje` y el `presupuesto_id`.
- RPC `perito_cambiar_estado_peritaje(p_reparacion uuid, p_estado text)` `SECURITY DEFINER`: valida `p_estado in ('pendiente','aprobado','rechazado')` y que la reparación tenga `perito_usuario_id = auth.uid()`; actualiza `estado_peritaje`.
- RPC para el PDF del perito: reutilizar/extender lo del Cliente (el perito necesita presupuesto + líneas + coche + cliente para renderizar el PDF vistaCliente de la reparación asignada). Se añade lo mínimo necesario (p. ej. `presupuesto_de_reparacion_perito(uuid)` que devuelve el presupuesto si la reparación es del perito, y reutilizar `mis_presupuestos`-style para líneas/coche). Detalle exacto en el plan.
- `grant execute ... to authenticated` en todas las RPCs. `notify pgrst, 'reload schema'`.

Sin policies RLS recursivas (lección 0076): el perito accede a todo por estas funciones `SECURITY DEFINER`, no por policies de tabla que se consulten entre sí.

**A.2 Edge Function `invitar-perito`** (patrón de `invitar-cliente`)

- Verifica rol llamante `tecnico`/`empresa`/`admin`.
- Cuerpo: `{ email, nombre? }`.
- Si el email ya es un usuario `perito` (via `buscar_usuario_por_email`): crea la colaboración `colaboraciones_perito {invitador_id: caller, perito_usuario_id}` (upsert idempotente). Devuelve `{ creado: false }`.
- Si no existe: `admin.auth.admin.createUser({ email, password: <aleatoria>, email_confirm: true, user_metadata: { rol: 'perito', nombre, must_change_password: true } })`; fija `profiles.rol = 'perito'` y nombre; crea la colaboración; intenta `admin.auth.admin.inviteUserByEmail`/email si procede (no bloqueante). Devuelve `{ creado: true, email, password_temporal }` para mostrar en pantalla.
- Desplegar vía MCP `deploy_edge_function` (como `invitar-cliente`).

### Fase B — UI en la ficha de reparación

- Nuevo componente `SelectorPerito` (en `CamposDatosVehiculo` o en `FichaReparacion`, junto al `SelectorColaboradora`): desplegable que carga `listar_peritos_disponibles(datos.empresa_colaboradora_id)`; valor = `datos.perito_usuario_id`; opción "Sin perito".
- Botón "+ añadir perito" inline → modal con email (+ nombre opcional) → llama a `invitar-perito`. Si `creado`, muestra un aviso con email + contraseña temporal (para copiar/pasar al perito) y añade el perito a la lista y lo selecciona. Si ya existía, lo selecciona.
- Se guarda `perito_usuario_id` en la reparación (parte del formulario/insert de `reparaciones`).
- Badge de `estado_peritaje` (pendiente/aprobado/rechazado) en la ficha, solo lectura para técnico/empresa.

### Fase C — Pantalla reducida del Perito + primer login

- Página `src/pages/MisPeritajes.tsx` (patrón de `MisPresupuestos.tsx`): lista `mis_reparaciones_perito()`. Por reparación: PDF del presupuesto (vistaCliente), coche+fotos, observaciones (solo lectura), y un selector de `estado_peritaje` (pendiente/aprobado/rechazado) que llama `perito_cambiar_estado_peritaje`.
- `RutaProtegida`: rol `perito` → redirige a `/mis-peritajes`.
- Cambio de contraseña forzado en el primer login:
  - Página `src/pages/CambiarContrasena.tsx`: pide contraseña nueva, `auth.updateUser({ password })`, y limpia el flag (`auth.updateUser({ data: { must_change_password: false } })`).
  - `RutaProtegida`: si el usuario tiene `must_change_password === true` en su metadata, redirige a `/cambiar-contrasena` (antes que cualquier otra ruta). Vale para cualquier rol; lo dispara el perito recién creado. Al terminar, sigue a su pantalla normal.

## Fuera de alcance (YAGNI)

- Pantalla de gestión de peritos aparte (se gestionan desde el desplegable + inline de la ficha).
- Historial/auditoría de cambios de estado de peritaje.
- Que el perito edite observaciones u otros campos (solo `estado_peritaje`).

## Limitaciones conocidas

- El email de credenciales depende de la config de Auth de Supabase (pendiente de Pau); por eso las credenciales se muestran SIEMPRE en pantalla (no se depende del email).
- El cambio de contraseña forzado se basa en un flag de `user_metadata`; un usuario avanzado podría eludir la redirección del cliente, pero no cambia sus permisos (el perito sigue con rol perito y RLS/funciones acotadas). Aceptable para el caso.

## Superficie a verificar

- Fase A: migración aplicada; `listar_peritos_disponibles` devuelve mis peritos + los de una colaboradora confirmada; aislamiento (no veo peritos de cuentas sin colaboración); `perito_cambiar_estado_peritaje` solo funciona sobre reparaciones del perito.
- Fase A.2: `invitar-perito` crea cuenta con contraseña temporal y devuelve credenciales; si el email ya es perito, solo enlaza.
- Fase B: desplegable lista peritos (mios + colaboradora), "añadir perito" muestra credenciales y asigna; `perito_usuario_id` persiste; badge de estado visible.
- Fase C: login del perito con la contraseña temporal → forzado a cambiarla → ve `/mis-peritajes` con sus reparaciones; edita estado (pendiente/aprobado/rechazado) y persiste; no ve nada más; otros roles no ven `/mis-peritajes`.
