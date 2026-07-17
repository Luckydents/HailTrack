# Usuarios Cliente

**Fecha:** 2026-07-17
**Sub-proyecto 2** de la tanda "usuarios cliente/perito + comisiones".

## Objetivo

Que talleres, concesionarios, compra-ventas y otros clientes puedan tener una
cuenta de usuario para **ver los presupuestos a su nombre** (en forma reducida) y
editar su estatus. Un técnico o empresa los invita por email: si ya tienen cuenta
se añaden como colaboradores; si no, se les crea la cuenta y se les manda el
acceso. Al crearla desde un cliente del catálogo, se le copian sus datos.

## Decisiones tomadas (brainstorming)

- Rol nuevo `cliente`; se elimina `taller` del enum (no se usa: 0 perfiles, sin
  CHECK en la DB).
- El presupuesto gana `cliente_usuario_id` (enlace directo al usuario Cliente);
  el usuario Cliente ve los presupuestos con su id, de cualquier técnico/empresa.
- El usuario Cliente puede editar **ambos** estatus: aprobación del presupuesto
  (`estado`) y estado del trabajo (`trabajo_estado`).
- Colaboración cliente = **añadido directo** (sin aceptación); el cliente es un
  espectador.
- Invitación/creación de cuenta vía **Edge Function** (service-role). Solo la
  crean técnico o empresa.
- Pantalla reducida del usuario Cliente: PDF, datos del coche (fotos),
  observaciones y los estatus. Nada de comisiones ni extras técnicos.

## Contexto del código actual

- `Rol = 'tecnico' | 'empresa' | 'admin' | 'comercial' | 'perito' | 'taller'`
  (`src/lib/tipos.ts`). Sin CHECK en `profiles.rol`. `RutaProtegida` no gatea por
  rol; solo exige sesión.
- `presupuestos.cliente_id` → `clientes` (catálogo, entidad). No hay enlace a un
  usuario. `estado` (`esperando_aprobacion | aprobado | denegado`),
  `trabajo_estado` (`en_reparacion | reparado | entregado | null`).
- `colaboraciones` (tecnico_id, empresa_id, estado) + `listar_colaboraciones` son
  de técnico/empresa; NO se tocan aquí (se usa una tabla nueva para clientes).
- No hay Edge Functions todavía (`supabase/functions` no existe). El deploy usa
  el token de `.env.local`.
- Perfil: `profiles` con datos fiscales, `comision_pct`, etc. `clientes` (entidad)
  con `nombre_fiscal`, `datos_fiscales`, `porcentaje` (=comisión), etc.

## Diseño

Tres fases, cada una construible/verificable por separado.

### Fase A — Rol `cliente` + enlaces

**Tipos:** `Rol` pasa a `'tecnico' | 'empresa' | 'admin' | 'comercial' | 'perito'
| 'cliente'` (quita `taller`, añade `cliente`).

**Migración** (`0072_usuarios_cliente.sql`):
```sql
alter table public.presupuestos
  add column if not exists cliente_usuario_id uuid references auth.users(id);
alter table public.clientes
  add column if not exists usuario_id uuid references auth.users(id);
```
- `clientes.usuario_id`: ata una ficha de cliente catálogo a la cuenta de usuario
  creada para ella.
- `presupuestos.cliente_usuario_id`: el usuario Cliente para quien es el
  presupuesto.

**Autorrelleno** (`CrearPresupuesto`): al guardar, si el `cliente_id` elegido
tiene `usuario_id`, se pone `cliente_usuario_id = ese usuario`. (Se carga el
`usuario_id` del cliente al seleccionarlo, junto a los demás datos del cliente
que ya se cargan en `clienteEntidad`.)

### Fase B — Invitación (Edge Function + UI)

**Tabla** (misma migración `0072`):
```sql
create table if not exists public.colaboraciones_cliente (
  id uuid primary key default gen_random_uuid(),
  invitador_id uuid not null references auth.users(id) default auth.uid(),
  cliente_usuario_id uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique (invitador_id, cliente_usuario_id)
);
alter table public.colaboraciones_cliente enable row level security;
create policy "colab_cliente_select" on public.colaboraciones_cliente
  for select using (invitador_id = auth.uid() or cliente_usuario_id = auth.uid() or public.es_admin());
create policy "colab_cliente_insert" on public.colaboraciones_cliente
  for insert with check (invitador_id = auth.uid() or public.es_admin());
create policy "colab_cliente_delete" on public.colaboraciones_cliente
  for delete using (invitador_id = auth.uid() or public.es_admin());
```

**Edge Function** `invitar-cliente` (`supabase/functions/invitar-cliente/`),
service-role, verifica que quien llama es técnico o empresa. Entrada:
`{ email, catalogoClienteId?: string }`. Lógica:
1. Buscar usuario por email (auth admin).
2. Si existe y su perfil es rol `cliente` → crear fila en `colaboraciones_cliente`
   (invitador = quien llama). Devolver `{ estado: 'colaborando' }`.
3. Si no existe → `admin.createUser({ email, email_confirm: true, password: <temporal> })`,
   fijar rol `cliente` en su perfil; si `catalogoClienteId`, copiar del catálogo
   (nombre fiscal, datos fiscales, comisión→comision_pct, etc.) al perfil y set
   `clientes.usuario_id`. Crear la colaboración. Enviar email con el enlace de
   acceso (o credenciales temporales). Devolver `{ estado: 'creado' }`.
4. Si existe pero NO es rol cliente → error controlado ("ese email ya es de otro
   tipo de usuario").

(El plan decidirá el mecanismo de email: `inviteUserByEmail` con redirect, o
`createUser` + contraseña temporal + email propio. Preferible `inviteUserByEmail`
para que el cliente fije su contraseña.)

**UI en Clientes** (`GestionClientes`/`GestionEntidades`): sección **"Clientes con
usuario"** que lista los `colaboraciones_cliente` del usuario (nombre/email del
cliente, vía RPC como `listar_colaboraciones`). Botón **"Invitar a Cliente"**:
- Caja de email. Al escribir/buscar, la Edge Function (o una consulta) dice si hay
  un usuario cliente con ese email.
- Si existe → botón "Invitar a colaborar".
- Si no → botón "Crear cuenta y enviar acceso".
- Desplegable opcional "Cliente del catálogo" para copiar sus datos.
- Solo visible para técnico/empresa.

### Fase C — Pantalla reducida del usuario Cliente + RLS + routing

**RLS presupuestos:** el usuario Cliente ve (SELECT) los presupuestos con
`cliente_usuario_id = auth.uid()`, y puede UPDATE solo de `estado` y
`trabajo_estado`. (Se añade a las políticas existentes de presupuestos una rama
para el cliente_usuario; la actualización restringida a esos dos campos se hace
con una función/columna, o con una política UPDATE que use un trigger que impida
cambiar otros campos. El plan elegirá; opción simple: política UPDATE para el
cliente_usuario y un trigger que revierta cambios en campos no permitidos.)

**Routing por rol:** `RutaProtegida` (o el layout) detecta rol `cliente` y lo
lleva a su pantalla `/mis-presupuestos`, sin acceso al panel normal. El resto de
rutas le redirigen ahí.

**Pantalla `/mis-presupuestos`** (`MisPresupuestos.tsx`): lista los presupuestos
del cliente en forma reducida. Por cada uno: número, coche (marca/modelo/matrícula
+ fotos), observaciones, botón "Ver PDF" (mismo `exportarPresupuestoPdf`, que ya
oculta comisiones), y los dos estatus **editables** (aprobación + estado del
trabajo). Nada de líneas de desglose, porcentajes ni extras.

## Alcance / YAGNI

- No se rehace el catálogo de clientes; el usuario Cliente es una capa encima.
- La reparación no se expone al cliente en esta fase (solo presupuestos); si hace
  falta, se acota aparte.
- El Perito es el sub-proyecto 3 (reutilizará la Edge Function y el patrón).
- Si el entorno bloquea el deploy de la Edge Function, se despliega por Pau o se
  cae a un magic-link de registro sin service-role (se decide en la Fase B).

## Archivos afectados

- `src/lib/tipos.ts` (Rol; `Presupuesto.cliente_usuario_id`; `Entidad.usuario_id`)
- `supabase/migrations/0072_usuarios_cliente.sql`
- `src/pages/CrearPresupuesto.tsx` (autorrelleno cliente_usuario_id)
- `supabase/functions/invitar-cliente/index.ts` (Edge Function)
- `src/components/GestionEntidades.tsx` o `GestionClientes` (sección + invitar)
- `src/components/RutaProtegida.tsx` / layout (routing por rol)
- `src/pages/MisPresupuestos.tsx` (pantalla reducida)
- RLS/RPC en la migración

## Verificación

Build + tests. En navegador: invitar a un cliente existente (aparece en "Clientes
con usuario"); invitar a uno nuevo (se crea cuenta, llega email); crear un
presupuesto para un cliente con cuenta (se enlaza `cliente_usuario_id`); entrar
como usuario Cliente y ver solo su pantalla reducida con PDF/coche/observaciones y
poder cambiar los estatus, sin ver comisiones ni desglose; no-regresión del panel
normal para técnico/empresa.
