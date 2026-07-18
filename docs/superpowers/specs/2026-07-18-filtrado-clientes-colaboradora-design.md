# Sub-proyecto 4 — Filtrado de clientes por empresa colaboradora + protección de pruebas

Fecha: 2026-07-18
Estado: aprobado (pendiente de plan de implementación)

## Contexto

Cuando el técnico A hace un presupuesto para una empresa colaboradora B, el
desplegable de Cliente hoy muestra **todos** los clientes de A (catálogo privado,
RLS `creado_por = auth.uid()`). Pau quiere que, al elegir la empresa colaboradora,
el desplegable muestre **solo los clientes de B** (los que la propia cuenta B ha
creado), y poder crear un cliente nuevo directamente en el catálogo de B.

Consecuencia de compartir clientes de B con A: A puede acabar habiendo reparado
coches para B. Si la relación se rompe y B cancela la colaboración o borra sus
datos (cliente, cuenta), A no debe perder la prueba del trabajo realizado (ficha
de reparación completa + PDF del presupuesto). Por eso el sub-proyecto incluye una
capa de protección con snapshots y PDF guardado.

## Modelo actual (relevante)

- `clientes`: catálogo privado por usuario. RLS SELECT/INSERT por `creado_por = auth.uid()` (+ admin). Columnas usadas como prueba: `nombre_comercial`, `nombre`, `datos_fiscales jsonb`, etc.
- `colaboraciones {tecnico_id, empresa_id, estado}`: colaboración confirmada entre dos cuentas reales. Cualquiera de los dos puede ser `auth.uid()`. El `colaboradoraId` que se elige en el presupuesto es la contraparte (`contraparte_id` de `listar_colaboraciones`).
- Presupuesto: `presupuestos.cliente_id` (referencia viva a `clientes`), `presupuestos.empresa_colaboradora_id` (cuenta B). El PDF se genera al vuelo desde el cliente vivo.
- Reparación: nace de un presupuesto (`crearFichaReparacion` copia `empresa_id`, `cliente_id`, `empresa_colaboradora_id`). Carga el cliente vivo (`.from('clientes').eq('id', cliente_id)`) y la empresa colaboradora vía `listar_colaboraciones`. Su "prueba PDF" = el PDF del presupuesto vinculado. Borrado compartido (sub-proyecto 1) ya impide que B borre de verdad la fila de la reparación de A.
- Componentes: `SelectorEntidad` (genérico empresas/clientes, con "+"), dentro de `CamposDatosVehiculo` (compartido presupuesto+reparación). En `CrearPresupuesto`, `SelectorColaboradora` fija `colaboradoraId` (estado del page, fuera de `CamposDatosVehiculo`).
- Storage ya en uso (subida de fotos en `CampoFoto`), así que la infraestructura de buckets existe.

## Decisiones de Pau

1. El desplegable muestra los clientes **de la empresa B** (visibilidad cruzada vía colaboración confirmada), no los propios de A etiquetados.
2. El botón "+ nuevo cliente" **crea el cliente en la cuenta de B**, mostrando un aviso de que se creará en la cuenta de la empresa colaboradora.
3. El filtro aplica **solo al crear presupuesto**. En la reparación el cliente ya viene heredado del presupuesto; no se filtra allí.
4. Protección de A: si B cancela la colaboración o borra sus datos, A debe conservar la ficha de reparación completa (coche, fotos, cliente, empresa colaboradora) y el PDF del presupuesto como prueba.
5. Nivel de prueba: **snapshot de datos + PDF guardado** (archivo inmutable en Storage), no solo referencia viva.

## Diseño

Se implementa en dos fases (un solo spec, un solo plan por fase o encadenadas).

### Fase A — Filtrado de clientes por empresa colaboradora

**A.1 Helper SQL**

```sql
create function public.es_colaborador_confirmado(otro uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.colaboraciones c
    where c.estado = 'confirmada'
      and (
        (c.tecnico_id = auth.uid() and c.empresa_id = otro) or
        (c.empresa_id = auth.uid() and c.tecnico_id = otro)
      )
  );
$$;
```

`SECURITY DEFINER` (mismo patrón que `es_admin()`), bypassa la RLS de
`colaboraciones` → evita cualquier ciclo de recursión RLS (lección de la 0076:
nunca una policy de tabla A que consulte tabla B cuya policy consulte A).

**A.2 RLS `clientes`**

- Ampliar la policy SELECT: `... OR public.es_colaborador_confirmado(clientes.creado_por)`. A puede leer los clientes de sus colaboradoras confirmadas (cubre el desplegable y la re-lectura del cliente al editar).
- Ampliar (o crear) la policy INSERT: `... OR public.es_colaborador_confirmado(creado_por)`. A puede insertar un cliente con `creado_por = B`.
- La pantalla de gestión `/clientes` filtra por `creado_por = auth.uid()` de forma explícita en la query, así que sigue mostrando solo los clientes propios (no se toca).

**A.3 Frontend**

- `SelectorEntidad`: nueva prop opcional `creadoPorFiltro?: string | null`. Cuando viene y `tabla === 'clientes'`:
  - Carga con `.eq('creado_por', creadoPorFiltro)` en vez de todos.
  - Recarga cuando cambia `creadoPorFiltro`.
  - Al crear inserta con `creado_por: creadoPorFiltro` y muestra en el modal un aviso: "Este cliente se creará en la cuenta de la empresa colaboradora."
- `CamposDatosVehiculo`: nueva prop opcional `colaboradoraId?: string | null`, que baja al `SelectorEntidad` de cliente como `creadoPorFiltro`. La reparación **no** la pasa (hereda del presupuesto).
- `CrearPresupuesto`: pasa `colaboradoraId` a `CamposDatosVehiculo`; al cambiar la colaboradora (`setColaboradoraId`), **limpia `cliente_id`** (un cliente de A no vale para B y viceversa).

Comportamiento resultante:
- Sin colaboradora → desplegable = clientes de A (como hoy).
- Con colaboradora B → desplegable = solo clientes de B; "+" crea en cuenta de B con aviso.

### Fase B — Protección de A (prueba que sobrevive)

**B.1 Snapshot de datos**

- Nuevas columnas `cliente_snapshot jsonb` y `empresa_colaboradora_snapshot jsonb` en `presupuestos` y en `reparaciones`.
- Se rellenan al guardar (crear/editar) copiando la identidad y datos fiscales:
  - cliente: `nombre_comercial`/`nombre`, `datos_fiscales`, y demás campos usados por el PDF/ficha.
  - empresa colaboradora: nombre (comercial/fiscal/personal, como los resuelve `listar_colaboraciones`) + datos fiscales disponibles del perfil de B.
- La ficha de reparación y el PDF del presupuesto **renderizan desde el snapshot**, no del row vivo. Así A conserva cliente + empresa + coche + fotos aunque B cancele o borre.
- El desplegable vivo (elegir/cambiar cliente) sigue necesitando la colaboración activa (RLS A.2), pero eso solo hace falta al crear/editar mientras la relación es buena.

**B.2 PDF guardado (documento inmutable)**

- Al guardar el presupuesto se genera el Blob del PDF (helper `archivoPresupuestoPdf` ya existente) y se sube a un bucket privado de Storage `presupuestos-pdf`, ruta `<presupuesto_id>.pdf`.
- Se guarda la ruta en nueva columna `presupuestos.pdf_path`.
- Al editar el presupuesto se **sobrescribe** el PDF con la versión actualizada (última versión = registro de A). Sin historial de versiones.
- El "Compartir PDF" de la reparación usa el PDF del presupuesto vinculado (no se duplica el archivo por reparación).
- Policies de Storage del bucket `presupuestos-pdf`:
  - Lectura: el dueño del presupuesto (A, `coche.creado_por`) y la empresa colaboradora (B, `presupuestos.empresa_colaboradora_id`).
  - Escritura: solo el dueño del presupuesto (A).
  - Si B borra su cuenta, A conserva el acceso (el objeto y la policy de A no dependen de B).

## Fuera de alcance (YAGNI)

- Historial de versiones del PDF (solo se guarda la última).
- Compartir el catálogo de clientes de B en la pantalla de gestión `/clientes` (sigue privada).
- Filtrado de clientes en la ficha de reparación (hereda del presupuesto).

## Limitaciones conocidas

- El snapshot puede quedar "desactualizado" si B edita su cliente después: A conserva los datos tal como estaban al guardar. Es el comportamiento deseado para una prueba (foto del momento del trabajo).
- Con la colaboración cancelada, A no puede volver a elegir clientes de B en el desplegable (queda vacío para B), pero conserva el ya guardado vía snapshot + PDF.

## Superficie a verificar

- Fase A: crear presupuesto con y sin colaboradora; desplegable filtrado; crear cliente para B con aviso; cambiar colaboradora limpia el cliente; aislamiento (A no ve clientes de una empresa NO colaboradora).
- Fase B: snapshot escrito al crear/editar presupuesto y reparación; ficha y PDF renderizan desde snapshot; PDF subido a Storage y accesible por A y B; simular pérdida de acceso vivo (revocar colaboración) y comprobar que A conserva ficha + PDF.
