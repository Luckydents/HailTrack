# Rediseño visual de HailTrack — minimalismo suave

## Contexto

HailTrack gestiona reparaciones de granizo (PDR). La usan técnicos, sobre todo desde el móvil en el taller. Toda la capa visual vive en un único fichero, `src/index.css`, mediante tokens CSS con tema claro/oscuro conmutable (`src/lib/tema.ts`, atributo `data-tema` en `:root`). Ningún componente `.tsx` lleva colores ni estilos en línea, lo que permite rediseñar la app entera sin tocar el JSX.

El diseño anterior (acento cobre, tarjetas con borde, cajas dentro de cajas) se percibía recargado: entre el borde de la pantalla y un dato podía haber hasta cinco bordes apilados.

## Objetivo

Rediseño visual completo, minimalista pero moderno, sin tocar funcionalidad ni estructura JSX.

Se probaron y descartaron dos direcciones intermedias, y conviene dejar constancia para no repetirlas:

- **Grafito + petróleo con formas suaves.** Correcto pero tímido; no se percibía como cambio.
- **"Instrumento": superficie plana, filetes de 1px, versalitas espaciadas y cifras monoespaciadas.** Minimalista de verdad, pero leía como una terminal de los 70. Descartada por el usuario.

La dirección final nace de esa segunda crítica.

## Dirección: minimalismo suave

**Principio rector: nada de líneas duras. Los límites se insinúan, no se dibujan.**

Tres mecanismos sustituyen al borde tradicional:

1. **Tintes en vez de trazos.** Los "bordes" son colores a 5–9 % de opacidad (`--border`, `--border-suave`): el límite se percibe sin llegar a leerse como una raya.
2. **Sombra difusa en vez de contorno.** La profundidad la dan sombras a dos capas: una de contacto (1–2 px) y otra amplia (16–56 px).
3. **Separadores que se desvanecen.** Los títulos de sección se subrayan con una línea que nace y muere en transparente (`--linea`, `--linea-accent`), en vez de cortar de lado a lado.

## Sistema

### Color

Acento teal, luminoso, único. Aparece solo donde hay algo activo o algo que pulsar.

```css
/* claro */
--accent: #0f7b8a;  --accent-hover: #0b626f;  --accent-texto: #ffffff;
--text: #16171a;    --text-suave: #5f6169;    --text-muted: #9a9da5;
--bg: #fbfbfc;      --tarjeta-bg: #ffffff;    --bg-terciario: #f3f4f6;
--border: rgba(22, 23, 26, 0.09);
--border-suave: rgba(22, 23, 26, 0.05);

/* oscuro */
--accent: #3fbccb;  --accent-hover: #59cfdc;  --accent-texto: #05242a;
--text: #f2f3f5;    --bg: #111214;            --tarjeta-bg: #17191c;
--border: rgba(255, 255, 255, 0.09);
```

Semánticos (`--exito`, `--alerta`, `--error`, `--info`) con variante propia por tema.

### Degradados

- `--superficie`: degradado vertical mínimo (blanco → casi blanco) para que las tarjetas no queden planas y muertas.
- `--accent-degradado`: fondo de los botones primarios y del avatar.
- **Halos radiales de acento** muy diluidos (13 % y 9 %), fijos al viewport, sobre el `body`: tiñen la app entera sin leerse como fondo de color. Requiere que `.app-shell-main` sea transparente.
- **Texto en degradado** en las tres cifras que importan: precio destacado de la ficha, total generado de la lista y logo del sidebar.
- **Halo radial detrás del dato principal**: el precio de la ficha y el total de la lista tienen superficie propia con un resplandor de acento difuminado.

### Cristal esmerilado

`backdrop-filter: saturate(180%) blur(20px)` sobre `--vidrio` (superficie al 72 % de opacidad) en todo lo que flota por encima del contenido: sidebar de escritorio, cabecera pegajosa del móvil, cajón lateral, desplegable del avatar y fondos de modal.

**Coste conocido:** el desenfoque consume GPU. Si se detectan tirones al hacer scroll en móviles antiguos de taller, desactivarlo por debajo de 1024 px y conservarlo solo en escritorio.

### Formas

- Radios: `--radio: 12px`, `--radio-sm: 10px`; 16 px en tarjetas y modales; 999 px en badges y chips.
- **Campos en color sólido, no degradado.** Decisión deliberada: el `select` lleva el chevron como imagen de fondo, y un degradado obliga a reescribir la capa `background` completa en cada `:hover`, lo que hace parpadear la flecha. Las reglas de hover y foco tocan únicamente `background-color`.
- Botones: píldora redondeada, degradado de acento, sombra teñida, hundimiento de 1 px al pulsar.
- Foco: halo difuso de 4 px (`box-shadow: 0 0 0 4px var(--accent-bg)`), nunca un contorno duro.

### Tipografía

Pila del sistema (sin fuente web). `font-variant-numeric: tabular-nums` global para que las columnas de precios cuadren. Pesos 500–600; nada de versalitas espaciadas.

### Alineación de formularios (subgrid)

Las celdas de `.grid-campos` no tienen todas la misma forma: un `<label>` es *texto + campo*, pero un `.selector-entidad` es *texto + campo + enlace "+"*. Con alturas distintas, los campos de una misma fila caían a distinta altura — se veía en "Tipo de trabajo" y "Porcentaje" frente a "Campaña", "Empresa" y "Cliente".

Solución: **subgrid**. Cada celda aporta tres raíles compartidos — `[etiqueta] [campo] [enlace]` — de modo que los campos cuadran siempre, ocupe lo que ocupe el texto de la etiqueta.

### Higiene de texto

Matrículas, modelos y nombres de empresa son largos e impredecibles:

- `overflow-wrap: anywhere` para que nada desborde su contenedor.
- `min-width: 0` en hijos de flex, o el texto largo empuja al precio fuera de la fila.
- El precio de la fila es ancla derecha fija: no se parte ni se encoge.
- Los nombres de archivo de los adjuntos se recortan con puntos suspensivos para no expulsar el botón de descarga.

## Alcance

- **Tocado:** `src/index.css` por completo.
- **No tocado:** JSX, lógica, rutas, nombres de clases CSS (para no romper referencias en los `.tsx`).

## Validación

Revisión visual en `npm run dev` sobre login, shell (sidebar de escritorio y cajón móvil), lista de reparaciones, ficha de reparación, ficha de presupuesto, modales y ajustes, en tema claro y oscuro.
