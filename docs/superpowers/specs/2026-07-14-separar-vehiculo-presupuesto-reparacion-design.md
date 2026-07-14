# Separar vehículo, presupuesto y reparación

## El problema

Hoy la tabla `reparaciones` (antes `coches`) hace tres papeles a la vez:

1. **El vehículo** — marca, modelo, matrícula, bastidor, fotos.
2. **El dueño del presupuesto** — `presupuestos.coche_id` apunta aquí, y los campos sueltos `num_presupuesto`, `precio_total`, `precio_desmontaje` guardan un presupuesto "clásico".
3. **La reparación** — `es_reparacion_activa`, horas, facturación, cobro.

De esa fusión salen todos los problemas que hemos ido tapando:

- Borrar una ficha se llevaba la otra por delante, porque ambas son la misma fila.
- "Vincular" un presupuesto no crea ningún vínculo: solo marca el coche como reparación activa, y te teletransporta a la ficha de *ese* coche.
- **No se puede desenlazar un presupuesto de una reparación**, porque no hay ningún enlace que soltar. La única operación posible es destruirlo.

Esto último es lo que pide el usuario y lo que hace inevitable el cambio.

## Decisiones de modelo (respondidas por Pau)

- **Cliente y empresa son del presupuesto.** Al enlazar un presupuesto, la reparación los hereda. Pero la reparación también debe poder elegirlos por su cuenta, porque existen presupuestos externos (de empresas que no usan HailTrack).
- **A quién se factura ("el pagador") se deduce, no se elige dos veces:** es la **empresa** del presupuesto; si el presupuesto no tiene empresa, es el **cliente** (el taller). De ese pagador sale el porcentaje.
- **El pagador heredado se puede cambiar, con aviso.** Por defecto la reparación factura a quien dice el presupuesto. Si el usuario lo cambia, la ficha avisa de que no coincide con el presupuesto enlazado. Se permite porque la realidad cambia entre presupuestar y reparar, pero nunca en silencio.
- **Campaña y porcentaje son de la reparación.** El porcentaje lo dicta el pagador, como ya ocurre hoy.
- **El presupuesto "clásico" se queda.** Un técnico que trabaja con una empresa ajena a HailTrack sube el presupuesto de esa empresa (PDF o foto) y mete el precio a mano. Es la única forma que tiene de llevar el control de esas reparaciones.
- **Un vehículo puede tener varias reparaciones**, cada una en su ficha. Al introducir los datos del coche debe avisarse de que ya existe una reparación (o un presupuesto) con esos datos, sin bloquear.

## Esquema propuesto

### `vehiculos` (nueva)

El coche, y solo el coche. Lo comparten presupuestos y reparaciones.

```
id, marca, modelo, color, matricula, bastidor,
foto_frontal_url, foto_trasera_url, foto_bastidor_url,
creado_por, created_at
```

Las fotos laterales siguen en `adjuntos`, ahora colgando de `vehiculo_id`.

### `presupuestos` (cambia)

```
id, vehiculo_id (NOT NULL)          ← antes coche_id
num_presupuesto, estado, trabajo_estado, esperando_piezas, esperando_pintura,
cliente_id, empresa_id, empresa_colaboradora_id   ← NUEVAS: hoy viven en la fila del coche
tarifa_hora, total_horas, total_desmontaje, total_presupuesto,
descuento_pct, total_facturar,
observaciones, creado_por, created_at
```

### `reparaciones` (se vacía de todo lo que no es reparación)

```
id,
vehiculo_id (NULL)                  ← lo trae el presupuesto enlazado; null tras desenlazar
presupuesto_id (NULL)               ← EL ENLACE. Desenlazar = ponerlo a null.

campana, tipo_trabajo, porcentaje,
cliente_id, empresa_id, empresa_colaboradora_id,   ← el pagador; heredado del presupuesto al enlazar

desmontaje_propio, desmontado_por,
num_presupuesto, precio_total, precio_desmontaje, presupuesto_url,  ← presupuesto clásico/externo
observaciones,
horas_invertidas, hora_inicio, hora_fin,
facturado, num_factura, enviado, pagado, fecha_enviado, fecha_pagado,
creado_por, created_at
```

Desaparece `es_reparacion_activa`: la existencia de la fila **es** la reparación.

### `adjuntos` (cambia)

Tres referencias excluyentes, con `check` de que exactamente una está puesta:

```
vehiculo_id (NULL)     ← fotos laterales del coche
reparacion_id (NULL)   ← adjuntos de "Observaciones y adjuntos" de la ficha
presupuesto_id (NULL)  ← ya existía
```

Esto es lo que garantiza que **al desenlazar un presupuesto, las observaciones y adjuntos de la reparación no desaparecen**: cuelgan de la reparación, no del presupuesto.

## El pagador

Quién paga la reparación no se elige por separado: se deduce.

```
pagador = empresa del presupuesto
       ?? cliente (taller) del presupuesto
```

Y el porcentaje de la reparación sale del porcentaje que tenga ese pagador, igual que hoy.

Al enlazar un presupuesto, la reparación **hereda** su cliente y su empresa. El usuario puede cambiarlos, pero entonces la ficha **avisa de que el pagador ya no coincide con el del presupuesto**. Es un aviso, no un bloqueo: la realidad cambia entre presupuestar y reparar, pero no debe cambiar en silencio.

En una reparación sin presupuesto (la externa) no hay nada que heredar: el usuario elige cliente y empresa en la propia ficha, y el pagador sale de la misma regla.

Las columnas `cliente_id` / `empresa_id` de `reparaciones` existen precisamente para eso: guardar **el pagador de esta reparación**, venga heredado o elegido a mano. No son una copia decorativa del presupuesto.

## El vehículo lo determina el presupuesto

Esta es la pieza que se entendió al revés en la primera versión de este documento, y conviene dejarla clara porque de ella depende todo lo demás.

**El coche de una reparación no es suyo: viene del presupuesto enlazado.** Enlazar trae el vehículo del presupuesto —marca, modelo, matrícula, bastidor, color y sus tres fotos— y lo vuelca en la ficha.

Por eso `reparaciones.vehiculo_id` **admite null**: al desenlazar, la reparación se queda sin coche hasta que se enlaza otro presupuesto o se teclean los datos a mano.

El motivo es práctico: **desenlazar existe para corregir un presupuesto equivocado**, y el equivocado casi siempre es el de *otro coche*. Si al soltarlo no se fueran también sus datos y sus fotos, la ficha se quedaría con el vehículo erróneo pegado. Por eso el buscador de presupuestos de la ficha busca entre **todos** los presupuestos, de cualquier vehículo.

**Lo que NO se va al desenlazar:** observaciones, adjuntos, horas invertidas y facturación. Eso lo escribe el técnico delante del coche, en tiempo real, así que siempre es válido, venga el presupuesto que venga. Es exactamente el motivo por el que los adjuntos de la ficha cuelgan de `reparacion_id` y no del vehículo.

## Cómo queda el flujo

- **Enlazar**: la reparación guarda `presupuesto_id`, adopta el **vehículo** del presupuesto y hereda sus **generales** (pagador y campaña). El total a facturar se calcula sobre el total del presupuesto (aplicando porcentaje y desmontaje, como manda `calculo.ts`).
- **Desenlazar**: `presupuesto_id = null` y `vehiculo_id = null`. Se van el coche, sus fotos y los generales heredados. **Sobreviven** observaciones, adjuntos, horas y facturación. El presupuesto **no se borra**.
- **Cambiar de presupuesto**: se desenlaza y se enlaza otro, de cualquier vehículo. Todos los datos del coche se actualizan de golpe.
- **Presupuesto externo**: no se enlaza nada. Se teclean los datos del coche (el guardado le crea su vehículo), se sube el PDF y se mete el precio a mano, y se eligen cliente, empresa y campaña en la propia ficha.

## Migración de datos

Estrategia *expand / migrate / contract*, en tres fases, para que la app nunca quede rota entre despliegues.

**Fase 1 — Expandir (sin romper nada).** Se crean `vehiculos`, las columnas nuevas y las referencias nuevas de `adjuntos`. Se rellenan a partir de los datos actuales:

1. Por cada fila de `reparaciones`, crear su `vehiculos` con los campos del coche.
2. `presupuestos.vehiculo_id` = el vehículo de su `coche_id`. Copiar `cliente_id`, `empresa_id` y `empresa_colaboradora_id` desde la fila del coche a cada presupuesto.
3. Las filas con `es_reparacion_activa = true` se quedan como la reparación de ese vehículo, con `presupuesto_id` apuntando a su presupuesto más reciente, si tiene.
4. `adjuntos`: los de categoría `lateral_*` pasan a `vehiculo_id`; el resto, a `reparacion_id` si hay reparación, y a `vehiculo_id` si no.

Las columnas viejas siguen existiendo y con sus datos. La app actual sigue funcionando.

**Fase 2 — Migrar el frontend.** Los 18 ficheros que hoy leen y escriben `reparaciones` pasan a las tablas nuevas. Se reescriben las políticas RLS (repartidas hoy por cinco migraciones) para `vehiculos`, `presupuestos` y `reparaciones`, conservando las reglas por rol: la empresa solo ve lo suyo, la colaboradora ve el presupuesto compartido.

**Fase 3 — Contraer.** Solo cuando la Fase 2 esté probada en producción: eliminar las columnas de vehículo de `reparaciones`, `es_reparacion_activa`, `adjuntos.coche_id` y el resto de restos.

Cada fase es un despliegue independiente. Si la Fase 2 sale mal, la Fase 1 no ha roto nada y se puede volver atrás.

## Aviso de duplicados

Al introducir matrícula o bastidor en una ficha nueva (de reparación o de presupuesto), se busca el vehículo. Si ya existe y tiene reparaciones o presupuestos, se avisa: *"Ya existe una reparación para este vehículo"*, con enlace a ella. **No se bloquea**: un mismo coche puede pasar por dos granizadas.

Al confirmar, se reutiliza la fila de `vehiculos` existente en vez de duplicarla, que es justo lo que hace útil separar el vehículo.

## Riesgos

- **Es una migración de datos sobre producción.** El paso 3 de la Fase 1 (decidir qué presupuesto enlaza cada reparación) es una heurística: se coge el más reciente. Si un vehículo tiene varios presupuestos, puede no ser el que el usuario habría elegido. Es reversible desde la app (basta con cambiar el presupuesto enlazado).
- **Las políticas RLS son la parte delicada.** Un error ahí no rompe la app: expone datos de un usuario a otro. Hay que revisarlas con lupa y probar con las tres cuentas (técnico, empresa, colaboradora).
- **Los ficheros del bucket no se mueven.** Las rutas de storage siguen siendo `adjuntos/{coche_id}/...`. Renombrarlas no aporta nada y multiplicaría el riesgo. Se quedan como están, aunque el nombre de la carpeta ya no coincida con el concepto.

## Fuera de alcance

- Mover un presupuesto de un vehículo a otro. Un presupuesto de un Golf es de ese Golf.
- Tocar el diseño visual, que ya está cerrado.
