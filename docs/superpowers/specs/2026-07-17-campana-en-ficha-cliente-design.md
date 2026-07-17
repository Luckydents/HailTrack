# Campaña por defecto en ficha de cliente y empresa

**Fecha:** 2026-07-17
**Tarea:** 9 de la tanda grande (ver memoria `estado-hailtrack`).

## Objetivo

Cada cliente y cada empresa pueden tener una **campaña por defecto**. Al crear un
presupuesto o una reparación para ellos, la campaña se autorellena. El técnico
puede cambiarla; si la que elige difiere de la por defecto, la interfaz avisa y
ofrece actualizar la por defecto. La campaña ya guardada en un presupuesto o
reparación es un **snapshot**: cambiar la por defecto del cliente/empresa NO
altera lo ya creado.

## Contexto del código actual

- `presupuestos.campana` y `reparaciones.campana` son **texto** (`string | null`),
  no FK. Ya son snapshot por diseño: se guarda el nombre, no una referencia.
- `campanas` (tabla `{id, nombre}`) es solo el catálogo del desplegable.
- `SelectorCampana` (componente): desplegable de campañas + botón "+" para crear
  una nueva. Interfaz `{ valor: string | null, onCambiar: (nombre) => void }`.
- `Entidad` es la forma compartida por `clientes` y `empresas`. Su formulario se
  edita con `CamposEntidad` dentro de `GestionEntidades` (una sola pantalla
  genérica para ambas tablas). `Entidad` NO tiene campaña todavía.
- `CrearPresupuesto` tiene `datos: ReparacionFormulario` (incluye `cliente_id`,
  `empresa_id`, `campana`) y un `useEffect` que carga `clienteEntidad` al cambiar
  `datos.cliente_id`.
- `FichaReparacion` también usa `datos` con cliente/empresa/campana. En la ruta
  "presupuesto externo" (sin presupuesto enlazado) el técnico elige a mano. Ya
  tiene un patrón de aviso reutilizable (`nota-campo aviso-pagador`) para cuando
  el pagador no coincide con el presupuesto enlazado.

## Diseño

### 1. Base de datos — migración `0065_campana_por_defecto.sql`

```sql
alter table public.clientes add column if not exists campana text;
alter table public.empresas add column if not exists campana text;
```

Nullable, sin default. Vacío = sin campaña por defecto.

### 2. Tipos

- `Entidad.campana: string | null` (nuevo campo).
- `entidadVacia()` devuelve `campana: null`.

Como `Entidad` es compartida y ahora ambas tablas (`clientes`, `empresas`) tienen
la columna, no hace falta condicionar por tabla: el campo aplica a las dos.

### 3. Helper aislado — `src/lib/campanaSugerida.ts` (nuevo, con tests)

Función pura, sin dependencias de React ni de Supabase:

```ts
export interface SugerenciaCampana {
  sugerida: string | null   // qué autorellenar; null = no autorellenar
  conflicto: boolean         // cliente y empresa tienen campañas distintas
}

export function sugerirCampana(args: {
  clienteCampana: string | null
  empresaCampana: string | null
  actual: string | null      // valor actual del campo campaña del presupuesto/reparación
}): SugerenciaCampana
```

Reglas (se normaliza cadena vacía y espacios a `null`):

1. `actual` no vacío → `{ sugerida: actual, conflicto: false }` (autorelleno solo
   si el campo está vacío; nunca pisa lo tecleado).
2. Ambas fuentes vacías → `{ sugerida: null, conflicto: false }`.
3. Solo una fuente con campaña → `{ sugerida: esa, conflicto: false }`.
4. Ambas con campaña, iguales → `{ sugerida: esa, conflicto: false }`.
5. Ambas con campaña, distintas → `{ sugerida: null, conflicto: true }` (no elige,
   deja que el usuario decida a mano).

Segundo helper para el aviso "difiere", también puro:

```ts
export function campanasQueDifieren(args: {
  elegida: string | null
  clienteCampana: string | null
  empresaCampana: string | null
}): { cliente: boolean; empresa: boolean }
```

Devuelve, para cada fuente que TIENE campaña por defecto, si difiere de la
`elegida`. Una fuente sin campaña por defecto nunca "difiere" (devuelve `false`);
así el botón de actualizar solo aparece cuando hay algo distinto que actualizar.

Tests (Vitest) cubren las 5 reglas de `sugerirCampana` y los casos de
`campanasQueDifieren` (ninguna difiere / solo cliente / solo empresa / ambas /
fuente vacía).

### 4. UI de la ficha de entidad — `CamposEntidad`

Añadir un `SelectorCampana` etiquetado "Campaña por defecto", enlazado a
`datos.campana`. Aparece en la ficha de cliente y en la de empresa (misma pantalla
genérica). Sin lógica extra: es un campo más del formulario.

### 5. Autorelleno + avisos — `CrearPresupuesto` y `FichaReparacion`

Ambas pantallas cargan la entidad de cliente y de empresa (hoy `CrearPresupuesto`
ya carga `clienteEntidad`; se añade `empresaEntidad` con el mismo patrón, y en
`FichaReparacion` lo equivalente). Con las dos entidades cargadas:

- **Autorelleno:** cuando cambian cliente o empresa, si `datos.campana` está
  vacío, calcular `sugerirCampana(...)` y, si `sugerida != null`, hacer
  `actualizar('campana', sugerida)`. Si `conflicto`, no autorellenar.

- **Aviso conflicto** (bajo el selector de campaña): visible cuando el campo está
  vacío y `sugerirCampana` da `conflicto`. Texto:
  "El cliente (*nombre*) y la empresa (*nombre*) tienen campañas por defecto
  distintas. Elige la campaña a mano." Usa el estilo de aviso existente
  (`nota-campo`, variante como `aviso-pagador`).

- **Aviso difiere + actualizar** (bajo el selector de campaña): cuando
  `datos.campana` no está vacío y `campanasQueDifieren(...)` marca alguna fuente.
  Muestra: "Difiere de la campaña por defecto de: *cliente* / *empresa*." y los
  botones correspondientes:
  - "Actualizar cliente" (si difiere el cliente)
  - "Actualizar empresa" (si difiere la empresa)
  - "Actualizar ambos" (solo si difieren las dos)

  Cada botón hace `update` de la columna `campana` en esa(s) tabla(s) para el id
  correspondiente, y refresca la entidad cargada en memoria para que el aviso
  desaparezca. No toca el presupuesto/reparación en curso.

### 6. Snapshot

No requiere trabajo: la campaña se guarda como texto en
`presupuestos.campana` / `reparaciones.campana`. Actualizar la por defecto del
cliente o la empresa no afecta a filas ya guardadas.

## Alcance / YAGNI

- El autorelleno solo actúa con el campo vacío; nunca pisa lo tecleado.
- En una reparación **enlazada a un presupuesto**, la campaña sigue viniendo del
  presupuesto (comportamiento actual intacto). El autorelleno/avisos solo actúan
  en la ruta manual/externa y en `CrearPresupuesto`.
- No se añade FK ni se migra el texto de campaña a referencias: fuera de alcance.
- El botón "actualizar por defecto" solo aparece cuando hay diferencia real.

## Archivos afectados

- `supabase/migrations/0065_campana_por_defecto.sql` (nuevo)
- `src/lib/tipos.ts` (campo `campana` en `Entidad`, `entidadVacia`)
- `src/lib/campanaSugerida.ts` (nuevo)
- `src/lib/campanaSugerida.test.ts` (nuevo)
- `src/components/CamposEntidad.tsx` (campo campaña por defecto)
- `src/pages/CrearPresupuesto.tsx` (carga empresa, autorelleno, avisos)
- `src/pages/FichaReparacion.tsx` (carga cliente/empresa, autorelleno, avisos)

## Verificación

Build limpio + tests verde. En navegador (dev): poner campaña por defecto a un
cliente y a una empresa; crear presupuesto y comprobar autorelleno, conflicto
(campañas distintas → aviso, sin autoelegir), difiere (elegir otra → aviso +
actualizar), y snapshot (cambiar la por defecto no cambia un presupuesto ya
guardado). Repetir en la ficha de reparación por la ruta externa.
