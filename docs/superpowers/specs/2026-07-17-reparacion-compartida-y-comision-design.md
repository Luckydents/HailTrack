# Reparación compartida + Comisión (reparto de 3)

**Fecha:** 2026-07-17
**Sub-proyecto 1** de la tanda "usuarios cliente/perito + comisiones". Los demás
sub-proyectos (usuarios Cliente, usuarios Perito, filtrado de clientes por
empresa colaboradora) tendrán su propio spec.

## Objetivo

Unificar los porcentajes dispersos en un **reparto de comisión de 3 partes**
(técnico / empresa / taller) por presupuesto y reparación, autorrellenado desde
los perfiles y editable, visible en las fichas pero nunca en el PDF. Y permitir
que una reparación sea **compartida**: la empresa que la crea puede asignar un
**técnico colaborador** (que también la edita) y/o una **empresa colaboradora**
(que solo la ve), con **borrado compartido** (soft-delete por parte) y sus
avisos.

## Decisiones tomadas (brainstorming)

- Comisión = se unifica con el `porcentaje` existente (no es un campo aparte).
- Las 3 comisiones se autorrellenan desde los perfiles/entidades de los
  participantes y son editables en la ficha.
- Deben **sumar 100%**; la ficha avisa si no cuadra.
- El **precio a facturar del que mira** = su comisión × base (el técnico ve su
  parte; la empresa la suya). La fórmula de `calcularPrecioAFacturar` no cambia,
  solo de dónde sale el %.
- **Absorción**: técnico sin empresa → el técnico absorbe la parte de empresa;
  empresa (creadora) sin técnico colaborador → la empresa absorbe la del técnico.
- Reparación compartida: creador + técnico colaborador editan; empresa
  colaboradora solo ve. Borrado por una parte → sigue existiendo para la otra;
  borrado definitivo solo cuando borran ambos (creador y técnico).
- Invitaciones/cuentas nuevas (Cliente/Perito) = otro sub-proyecto (Edge
  Function). Aquí NO se crean cuentas.

## Contexto del código actual

- `entidades` (tablas `clientes` y `empresas`) tienen `porcentaje` (default 50),
  editado en `CamposEntidad`. Es "mi parte" del total.
- `reparaciones` tienen: `creado_por` (default auth.uid()), `porcentaje`,
  `empresa_id`, `empresa_colaboradora_id`, `cliente_id`, `presupuesto_id`. NO
  tienen técnico asignado ni flags de borrado ni columnas de comisión.
- `presupuestos` tienen `creado_por`, `empresa_id`, `empresa_colaboradora_id`,
  `cliente_id`. NO tienen `porcentaje` ni comisión.
- `profiles` tienen `comision_pieza_pct`/`comision_pieza_modo` (cambio de pieza,
  distinto). NO tienen comisión de reparto.
- `precioAFacturarDe(coche, presupuesto)` / `calcularPrecioAFacturar(coche)`:
  `base = desmontaje_propio ? precio_total : precio_total - precio_desmontaje`;
  `precio = porcentaje/100 × base`. En un presupuesto enlazado usa
  `total_facturar`/`total_desmontaje` del presupuesto.
- Al crear reparación desde presupuesto (`FichaPresupuesto`) hoy hace
  `porcentaje: clienteEntidad?.porcentaje ?? 50`. En `CamposDatosVehiculo` el
  porcentaje se pone desde la empresa/cliente elegido.
- RLS reparaciones: SELECT `creado_por=me OR empresa_id=mi_empresa_id OR
  es_admin()`; UPDATE/DELETE `creado_por=me OR es_admin()`.
- `empresa_colaboradora_id` = id de USUARIO (contraparte de una colaboración
  confirmada, ver `listar_colaboraciones` → `contraparte_id`). Igual el técnico
  colaborador será un id de usuario.
- `SelectorColaboradora` (presupuesto) lista colaboraciones confirmadas; hoy no
  se usa en la ficha de reparación.

## Diseño

Se implementa en 4 fases, cada una construible y verificable por separado.

### Fase 1 — Comisión en perfiles y catálogos

**Migración** (`0068_comision_reparto.sql`):
```sql
alter table public.profiles add column if not exists comision_pct numeric not null default 0;
```
(Los catálogos `clientes`/`empresas` ya tienen `porcentaje`; se reutiliza como
"comisión" sin cambiar la columna.)

**Tipos:** `Profile.comision_pct: number`.

**UI:**
- `CamposEntidad` (ficha cliente/empresa catálogo): la etiqueta del campo
  `porcentaje` pasa de "Porcentaje (%)" a "Comisión (%)". Mismo dato.
- `PerfilFormulario` (pestaña Cuenta): nuevo campo "Comisión (%)" enlazado a
  `profile.comision_pct` (patrón texto como `impuestos_pct`).

### Fase 2 — Reparto de comisión en el presupuesto

**Migración** (`0069_comision_presupuesto.sql`):
```sql
alter table public.presupuestos
  add column if not exists comision_tecnico_pct numeric not null default 0,
  add column if not exists comision_empresa_pct numeric not null default 0,
  add column if not exists comision_taller_pct  numeric not null default 0;
```

**Autorrelleno al crear** (`CrearPresupuesto`), con la comisión de cada
participante:
- **Técnico** = si el creador es técnico → su `profile.comision_pct`; si el
  creador es empresa → 0 (la absorbe la empresa, ver absorción).
- **Empresa** = si el creador es empresa → su `profile.comision_pct`; si hay
  empresa colaboradora → la comisión de esa empresa (vía RPC, ver abajo); si el
  creador es técnico y no hay empresa colaboradora → 0 (la absorbe el técnico).
- **Taller** = comisión del cliente (`clientes.porcentaje`).

**Absorción** (regla pura, en un helper testeable
`src/lib/comisionReparto.ts`):
```ts
export interface Reparto { tecnico: number; empresa: number; taller: number }
// Reparto "efectivo" para facturar, aplicando la absorción:
// - Sin técnico (empresaCreadora y sin técnico asignado): empresa += tecnico, tecnico = 0
// - Sin empresa (tecnicoCreador y sin empresa colaboradora): tecnico += empresa, empresa = 0
export function repartoEfectivo(base: Reparto, args: {
  hayTecnico: boolean; hayEmpresa: boolean
}): Reparto
```
Los `comision_*_pct` guardados son los **nominales** (lo que puso cada perfil);
`repartoEfectivo` calcula quién factura qué. La suma nominal de los presentes
debe dar 100% (aviso si no).

**RPC** `comision_de_usuario(uid)` (SECURITY DEFINER) que devuelve el
`comision_pct` de un perfil, porque un usuario no puede leer el perfil de otro
por RLS. Se usa para la comisión de la empresa colaboradora y del técnico
colaborador. Alternativa: ampliar `listar_colaboraciones` para incluir
`contraparte_comision_pct` (preferible, una sola llamada). El plan elegirá.

**Ficha de presupuesto** (`FichaPresupuesto`): sección "Comisiones" que muestra
Técnico / Empresa / Taller con sus %, la del rol del que mira **resaltada**
(clase CSS discreta, sin renombrar). Editable (actualiza los `comision_*_pct`
del presupuesto). Aviso si no suman 100%. **No** se toca el PDF.

**Precio a facturar:** `precioAFacturarDe` gana una variante que, dado el rol del
que mira y el reparto efectivo, usa la comisión de ese rol en vez del
`porcentaje` suelto. En la lista y estadísticas, el precio del que mira sale de
su comisión. (El `porcentaje` de la reparación se sigue guardando = comisión del
técnico, para compatibilidad con lo ya calculado.)

### Fase 3 — Técnico colaborador y empresa colaboradora en la reparación

**Migración** (`0070_reparacion_compartida.sql`):
```sql
alter table public.reparaciones
  add column if not exists tecnico_colaborador_id uuid references auth.users(id),
  add column if not exists comision_tecnico_pct numeric not null default 0,
  add column if not exists comision_empresa_pct numeric not null default 0,
  add column if not exists comision_taller_pct  numeric not null default 0;
```
(`empresa_colaboradora_id` ya existe en reparaciones.)

**RLS reparaciones** (reemplazar políticas):
- SELECT: `creado_por = me OR tecnico_colaborador_id = me OR
  empresa_colaboradora_id = me OR empresa_id = mi_empresa_id OR es_admin()`.
- UPDATE: `creado_por = me OR tecnico_colaborador_id = me OR es_admin()`
  (la empresa colaboradora NO edita).
- DELETE: se sustituye por soft-delete (Fase 4); mientras, mantener
  `creado_por = me OR es_admin()`.

**UI ficha de reparación** (`FichaReparacion`):
- Selector **"Técnico colaborador"** (nuevo), visible cuando el creador es
  empresa (o siempre, editable por el creador). Lista los técnicos con
  colaboración confirmada (RPC/`listar_colaboraciones` filtrando técnicos). Al
  asignar uno, ese técnico podrá editar (RLS) y la absorción cambia.
- Selector **"Empresa colaboradora"** (nuevo en la ficha de reparación, reutiliza
  `SelectorColaboradora`): solo ve, no edita.
- La sección "Comisiones" (como en el presupuesto) con la del que mira
  resaltada; editable por quien puede editar; solo lectura para la empresa
  colaboradora.
- `soloLectura` se extiende: además de la regla actual (empresa que no es dueña),
  el técnico colaborador **sí** edita; la empresa colaboradora **no**.

**Autorrelleno de comisión en la reparación:** hereda del presupuesto enlazado;
al cambiar el técnico colaborador o la empresa colaboradora, recalcula la
absorción.

### Fase 4 — Borrado compartido (soft-delete) + avisos

**Migración** (`0071_borrado_compartido.sql`):
```sql
alter table public.reparaciones
  add column if not exists oculta_creador boolean not null default false,
  add column if not exists oculta_tecnico boolean not null default false;
```
(La empresa colaboradora es solo-vista; "quitar de mi lista" se resuelve con un
tercer flag `oculta_empresa_colab` — se añade también.)

**Semántica de borrado:**
- "Dueños" = el creador y (si lo hay) el técnico colaborador.
- Al pulsar "Eliminar", se marca el flag del que borra (`oculta_creador` si es el
  creador, `oculta_tecnico` si es el técnico). La empresa colaboradora marca
  `oculta_empresa_colab`.
- Si tras marcar, **todos los dueños** tienen su flag a true → se **borra de
  verdad** la fila y sus archivos (misma limpieza que hoy en `handleEliminar`).
  Si queda algún dueño sin borrar → la fila permanece, oculta solo para quien
  borró.
- Si no hay técnico colaborador, el único dueño es el creador → su borrado es
  definitivo (comportamiento actual).

**RLS SELECT** filtra lo oculto para el que mira:
`(creado_por=me AND NOT oculta_creador) OR (tecnico_colaborador_id=me AND NOT
oculta_tecnico) OR (empresa_colaboradora_id=me AND NOT oculta_empresa_colab) OR
(empresa_id=mi_empresa_id) OR es_admin()`.

**Avisos (UI):**
- Empresa borra (con técnico asignado): "La ficha seguirá existiendo con todos
  sus datos para el técnico."
- Técnico borra: "La reparación seguirá existiendo con todos sus datos para la
  empresa."
- Empresa colaboradora quita de su lista: "La ficha seguirá existiendo para las
  partes; solo se quita de tu lista."
- **Al guardar la creación con técnico seleccionado:** modal de confirmación:
  "¿Es correcto el técnico *X*? Para borrar definitivamente esta reparación
  deberá borrarla tanto la empresa como el técnico."

## Alcance / YAGNI

- No se crean cuentas de usuario aquí (Cliente/Perito = otro sub-proyecto).
- El PDF no cambia: las comisiones nunca salen impresas.
- La comisión del cliente sigue viviendo en `clientes.porcentaje` (catálogo);
  cuando exista el usuario Cliente (otro sub-proyecto) usará su `comision_pct`.
- No se rehace el motor de precios; solo cambia de dónde sale el % del que mira.
- El "técnico colaborador" se elige entre colaboraciones confirmadas ya
  existentes; gestionar colaboraciones no es parte de esta tanda.

## Archivos afectados

- `supabase/migrations/0068`–`0071` (nuevas)
- `src/lib/tipos.ts` (`Profile.comision_pct`; `Presupuesto`/`Reparacion` +
  comisiones, `tecnico_colaborador_id`, flags de borrado)
- `src/lib/comisionReparto.ts` (+ test) — `repartoEfectivo`, suma/validación
- `src/components/CamposEntidad.tsx` (etiqueta Comisión)
- `src/components/PerfilFormulario.tsx` (campo comisión)
- `src/pages/CrearPresupuesto.tsx` (autorrelleno + guardado comisiones)
- `src/pages/FichaPresupuesto.tsx` (sección Comisiones)
- `src/pages/FichaReparacion.tsx` (selectores técnico/empresa colaboradora,
  comisiones, soloLectura, borrado compartido + avisos)
- `src/pages/ListaReparaciones.tsx` / `src/lib/estadisticas.ts` (precio del que
  mira desde su comisión)
- RPC en migración (comisión de contraparte)

## Verificación

Build + tests (incluye `comisionReparto.test.ts`). En navegador: poner comisión
en perfil y en catálogos; crear presupuesto (ver reparto autorrellenado, la del
rol resaltada, aviso si ≠100%, nada en PDF); crear reparación asignando técnico
colaborador (confirmación al guardar); comprobar que el técnico puede editar y la
empresa colaboradora solo ve; borrado por una parte deja la ficha para la otra,
borrado por ambos la elimina; precio a facturar del que mira según su comisión;
no-regresión de presupuestos/reparaciones sin colaboradores.
