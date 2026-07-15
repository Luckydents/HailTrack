# Presupuesto de "Golpes y colisiones" — diseño

**Fecha:** 2026-07-15
**Estado:** aprobado (pendiente de revisión final del usuario antes del plan)

## Objetivo

Añadir un segundo modelo de presupuesto, **Golpes y colisiones**, junto al de
Granizo que ya existe. El tipo de trabajo se elige en el paso 1 del asistente de
crear presupuesto y determina qué modal aparece al clicar una pieza en el paso 2.
De paso, se **unifican** los tipos de trabajo `Golpe de parking` y `Colisión` en
uno solo: `Golpes y colisiones`.

## Filosofía de precio (del documento "2. Tarifas.docx")

El precio de golpes/colisiones sale de un **nivel 1-4**. El nivel lo marca el
tiempo estimado, la dificultad y el riesgo, pero se deduce de criterios
objetivos (tamaño, si está clavado, acceso, desmontaje, nº de golpes). "El tiempo
manda": el nivel es, en última instancia, juicio del técnico.

| Nivel | Criterios | Precio |
|-------|-----------|--------|
| **N1** — sencillo | ≤45 min · ≤5 cm Ø o 12,5 cm lineal · no clavado · accesible · hasta 3 golpes muy sencillos en la pieza | **150 €** |
| **N2** — medio | ≤2 h · ≤15 cm Ø o 25 cm lineal · puede estar clavado / desmontaje parcial | **250 €** buen acceso · **300 €** panelado interior (puerta/maletero/capó) o acceso complejo |
| **N3** — grande | 15-30 cm Ø o ≤45 cm lineal · ≤3 h · desmontaje complejo (puerta entera, maletero, techo) | **450 €** (no varía por desmontaje) |
| **N4** — complejo | >30 cm · ≥3 h · dificultad extraordinaria | **550 € + 100 €/hora estimada por encima de 3 h** |

Varios golpes en la misma pieza (revisión 15 jul): se **itemizan uno a uno**,
cada golpe con su propio nivel y precio; el subtotal de la pieza es la suma de
sus golpes. (Sustituye a la regla inicial de "elevar el nivel / no cobrar golpe
a golpe": el técnico pidió poder meter golpes de distintos niveles en la misma
pieza.) Cada golpe se guarda como su propia línea en `presupuesto_lineas`
(mismo `panel` repetido). La columna `num_golpes` queda sin uso.

## Alcance y no-alcance

**En alcance:**
- Unificar `TipoTrabajo` a `'Granizo' | 'Golpes y colisiones'` + migrar datos.
- Selector de tipo de trabajo en el paso 1 del asistente de presupuesto.
- Modal guiado nuevo para golpes/colisiones en el paso 2.
- Motor de precio por niveles.
- Guardar las líneas de golpes/colisiones y pintarlas en ficha y PDF.

**Fuera de alcance:**
- Cambiar el flujo de Granizo (queda idéntico).
- Cambiar el paso 1 salvo mostrar el selector de tipo (ya existía, estaba oculto en presupuesto).
- Pantallas/roles nuevos.

## Cambios de datos

### Unificación del enum
`TipoTrabajo` pasa a `'Granizo' | 'Golpes y colisiones'`.
Migración: `update` de las filas con `tipo_trabajo in ('Golpe de parking','Colisión')`
a `'Golpes y colisiones'` (en `reparaciones`; y en cualquier otra tabla que lo
tenga). Decisión del usuario: **convertir todas** las filas existentes.

### `presupuestos.tipo_trabajo`
Hoy `tipo_trabajo` vive en `reparaciones`, no en `presupuestos`. Como ahora el
presupuesto determina el modelo de precio, se añade columna
`tipo_trabajo text not null default 'Granizo'` a `presupuestos`. Los presupuestos
existentes quedan como Granizo (su comportamiento actual).

### `presupuesto_lineas` — columnas nulables nuevas
La tabla es hoy 100 % Granizo (`golpes_s/m/l/xl`, `factor_*`, `subtotal_panel`).
Se añaden columnas **nulables** para las líneas de golpes/colisiones:

- `nivel` smallint (1-4)
- `tamano` text (`'pequeno' | 'mediano' | 'grande' | 'muy_grande'`)
- `clavado` boolean
- `num_golpes` smallint
- `acceso` text (`'buen_acceso' | 'panelado_interior' | 'complejo'`)
- `horas_adicionales` numeric (solo N4)
- `precio_manual` numeric (override opcional; si está, manda sobre el precio del nivel)

El precio final de la línea se sigue guardando en `subtotal_panel` (columna
existente). Una línea es Granizo o Golpes/colisiones según qué columnas estén
rellenas; no se mezclan en una misma línea.

## Flujo de UI

### Paso 1 — datos del vehículo (casi intacto)
Se muestra el selector **Tipo de trabajo** (`Granizo` / `Golpes y colisiones`)
también en el contexto `presupuesto` de `CamposDatosVehiculo` (hoy oculto por
`!esPresupuesto`). El resto del paso 1 queda igual. El tipo elegido se guarda en
el estado del formulario y, al guardar, en `presupuestos.tipo_trabajo`.

### Paso 2 — daños por pieza (bifurca según tipo)
Mismo grid de paneles. Al clicar una pieza:
- `Granizo` → `ModalDanosPanel` actual (S/M/L/XL + matriz). Sin cambios.
- `Golpes y colisiones` → **`ModalGolpesColisiones`** (nuevo).

#### `ModalGolpesColisiones` (selector guiado, multi-golpe)
El modal de una pieza gestiona una **lista de golpes** (botón "+ Añadir otro
golpe", quitar por golpe). Cada golpe tiene:

1. **Tamaño del golpe**: Pequeño (hasta 5 cm de diámetro o 12,5 cm de largo) ·
   Mediano (hasta 15 cm / 25 cm) · Grande (de 15 a 30 cm de diámetro o hasta
   45 cm de largo) · Muy grande (más de 30 cm de diámetro o más de 45 cm de largo).
2. **Intensidad** (extra técnico, reemplaza a "¿clavado?"): Leve +0% · Normal +0%
   · Clavado +15% · Dificultad extraordinaria +20%. Guardado en
   `presupuesto_lineas.intensidad` (migración `0051`).
3. **Desmontaje** por golpe (documento "desmontajes.txt", reemplaza al antiguo
   "acceso"): Sin desmontaje 0 € · Simple 40 € · Parcial 80 € · Plus 120 € ·
   Completo 160 € · Extraordinario 250 €. Es un importe que se **suma** al precio
   del golpe (no le afectan los extras %). Guardado en `presupuesto_lineas.desmontaje`
   (migración `0052`). El técnico juzga el desmontaje de cada golpe teniendo en
   cuenta el anterior (el primero puede dejar hecho parte del segundo).
4. (solo si el nivel es N4) **Horas estimadas por encima de 3 h**: número.

Al quitarse el acceso, **N2 es fijo 250 €** (el esfuerzo de desmontaje lo cobra
la escala aparte). El campo de desmontaje € libre de la pantalla final se
mantiene, además del desmontaje por golpe.

**Nivel sugerido por golpe** (`calcularNivelSugerido({ tamano, intensidad })`):
- Base por tamaño: pequeño→1, mediano→2, grande→3, muy grande→4.
- Intensidad clavado o dificultad extraordinaria + base N1 → sube a N2.

La intensidad aporta su % igual que los demás extras, sobre el precio base.

El subtotal de la pieza = suma del precio de cada golpe.

**Extras técnicos por golpe** (añadido 15 jul, documento "Extras técnicos.docx").
Acumulables: se suman sus porcentajes y se aplican sobre el precio base del
golpe (`precio = base × (1 + %extras/100)`; base = precio del nivel o el manual).
Se guardan por línea (`extra_*` en `presupuesto_lineas`, migración `0049`).
- Aluminio +25% · GPR only +20% · Solo varilla +20% · Estirado (powerbox/hotbox)
  +20% · Acceso técnico controlado +5% (checkboxes independientes).
- Línea/nervio afectado: Leve +5% / Medio +10% / Grave +15% (uno o ninguno).

**Descuentos** (pantalla final, SIEMPRE después de los extras). Dos con nombre,
**excluyentes entre sí**: Compra-venta −20% / Referidos −5%, guardados en
`presupuestos.descuento_tipo`. Más el campo de % libre (`descuento_pct`). El
descuento total = % nombrado + % libre, aplicado una vez sobre
(total presupuesto + desmontaje).

El modal muestra `Nivel sugerido: [N_ ▾]` en un desplegable **editable** (1-4): el
técnico confirma o lo cambia a mano ("el tiempo manda").

**Precio del nivel** (`precioNivel`):
- N1 → 150.
- N2 → 250 (acceso = buen_acceso) / 300 (acceso = panelado_interior o complejo).
- N3 → 450.
- N4 → 550 + 100 × `horas_adicionales`.

**Override de precio** (decisión del usuario: permitido): campo opcional
`Precio (€)` que, si se rellena, sustituye al precio del nivel. Se guarda en
`precio_manual`. El subtotal de la pieza = `precio_manual ?? precioNivel(...)`.

Al guardar la pieza, se almacena en el estado una línea con: `panel`, `nivel`,
`tamano`, `clavado`, `num_golpes`, `acceso`, `horas_adicionales`, `precio_manual`,
`subtotal`.

### Paso 3 — revisión y total (igual)
- Total presupuesto = suma de `subtotal` de todas las piezas.
- Campos `desmontaje` y `descuento %` se mantienen tal cual (opcionales). Para
  golpes/colisiones el desmontaje ya va dentro del nivel, así que normalmente se
  deja a 0, pero el campo sigue disponible.
- La tabla de revisión pinta columnas según el tipo (Nivel + precio para
  golpes/colisiones; S/M/L/XL para Granizo).

### Ficha del presupuesto y PDF
`ListaPresupuestos`/`FichaPresupuesto` y `exportarPresupuestoPdf` pintan la tabla
de líneas según `presupuestos.tipo_trabajo`:
- Granizo: columnas Panel · S · M · L · XL · Factor · Subtotal (actual).
- Golpes y colisiones: columnas Pieza · Nivel · (detalle: tamaño/clavado/nº/acceso) · Subtotal.

## Motor de precio (módulo nuevo)

`src/lib/precioGolpes.ts`:
- `type Tamano = 'pequeno' | 'mediano' | 'grande' | 'muy_grande'`
- `type Acceso = 'buen_acceso' | 'panelado_interior' | 'complejo'`
- `calcularNivelSugerido({ tamano, clavado, numGolpes }): 1|2|3|4`
- `precioNivel({ nivel, acceso, horasAdicionales }): number`

Funciones puras, sin dependencias de React ni de la base de datos, testeables en
aislamiento (verificar los valores del documento: N1=150, N2=250/300, N3=450,
N4=550+100/h).

## Componentes tocados / nuevos

| Archivo | Cambio |
|---------|--------|
| `src/lib/tipos.ts` | `TipoTrabajo` unificado; `Presupuesto.tipo_trabajo`; `PresupuestoLinea` + columnas nulables |
| `src/lib/precioGolpes.ts` | **nuevo** — motor de nivel y precio |
| `src/components/CamposDatosVehiculo.tsx` | mostrar selector tipo de trabajo en contexto presupuesto; lista `TIPOS_TRABAJO` unificada |
| `src/components/ModalGolpesColisiones.tsx` | **nuevo** — modal guiado |
| `src/pages/CrearPresupuesto.tsx` | estado del tipo; bifurcar modal en paso 2; construir líneas de golpes; total |
| `src/pages/FichaPresupuesto.tsx` / `ListaPresupuestos` | pintar líneas según tipo |
| `src/lib/exportarPresupuestoPdf.ts` | tabla PDF según tipo |
| `supabase/migrations/0048_*.sql` | unificar enum + migrar datos + `presupuestos.tipo_trabajo` + columnas nulables en `presupuesto_lineas` |

## Pruebas

- Unitarias de `precioGolpes.ts`: los valores del documento, incluidos los saltos
  de nivel por clavado y por >3 golpes, y N4 con horas adicionales.
- Verificación en navegador de principio a fin: crear un presupuesto de golpes y
  colisiones con varias piezas de distintos niveles, comprobar total, guardar,
  ver ficha y ambos PDF.
- Confirmar que el flujo de Granizo sigue idéntico (no-regresión).
