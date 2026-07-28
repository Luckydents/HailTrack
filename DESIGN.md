# PDRTrack — sistema visual

Minimalismo de lujo para una herramienta de trabajo. Todo lo de abajo vive en
`src/index.css`; los componentes no llevan colores propios.

## Las tres reglas

1. **El papel es neutro, no crema.** Fondo `#f7f7f6` con croma cero. El calor lo
   pone el acento, nunca el fondo.
2. **La acción primaria es tinta.** El acento (azul acero) se reserva para lo
   activo, lo seleccionado, el foco y los enlaces; nunca rellena un botón.
3. **El límite se dibuja con 1 px, no con sombra.** La sombra queda solo para lo
   que de verdad flota: menús y modales.

## Escena

Un técnico de pie en el taller o bajo la carpa de una campaña de granizo, con
luz alta y a veces guantes; y la oficina revisando cifras. De ahí salen el tema
claro por defecto, el contraste alto y los objetivos táctiles grandes.

## Tokens

| Rol | Claro | Oscuro |
|---|---|---|
| Fondo | `#f7f7f6` | `#121315` |
| Superficie | `#ffffff` | `#1a1b1e` |
| Tinta | `#16171a` | `#f2f2f1` |
| Texto suave / muted | `#55575c` / `#6b6d73` | `#a2a3a6` / `#8b8c90` |
| Borde / borde fuerte | `#e2e2e0` / `#c9c9c6` | `#2b2c30` / `#3d3e43` |
| Acento (azul acero) | `#2a5c7a` (6.7:1) | `#7fb6d9` (8.5:1) |
| Acción primaria | `#1b1c1f` | `#f2f2f1` |

Radios: 12 / 10 / 8 px. Motion: 160 ms de salida (`--dur`), 280 ms para entradas
de pantalla. Tipografía: Geist para todo, Geist Mono para cifras.

## Un color por métrica

Reparaciones fija el vocabulario; la etiqueta pequeña se queda siempre en
`--text-muted`, el color va en la cifra.

| Métrica (Reparaciones) | Color |
|---|---|
| Total generado | `--stat-destacado` |
| Total facturado | `--text` (no es un aviso) |
| Total cobrado | `--exito` |
| Total por cobrar | `--error` |
| Total sin facturar | `--text-suave` |

`--stat-destacado` es la cifra grande: verde luminoso (`#1f8f59`) en claro y
**blanco** en oscuro, donde sobre grafito manda más que cualquier color.

Estadísticas usa **el mismo vocabulario, sin rojo**: allí ninguna cifra es una
deuda, así que el hueco del rojo lo ocupa el azul informativo.

| Métrica (Estadísticas) | Color |
|---|---|
| Media por reparación | `--stat-destacado` |
| Media por hora | `--exito` |
| Media por día | `--info` |
| Media por semana | `--alerta` |
| Media por mes | `--text-suave` |

## Componentes

- **Botón primario**: tinta sólida, sin sombra ni degradado.
- **Secundario**: superficie + borde; es el que más se repite, así que es el que
  menos grita.
- **Peligro**: texto rojo; el fondo solo aparece al pasar por encima.
- **Enlace**: acento con subrayado fino.
- **Campos y desplegables comparten borde y radio**: un desplegable tiene que
  leerse como un control, no como texto suelto.
- **Tarjetas planas**: borde de 1 px, sin elevación. Al pasar por encima cambia
  el borde y el fondo — nunca la altura, la opacidad ni una capa superpuesta.
- **Pieza con daños (paso 2 del presupuesto)**: verde (`--exito` sobre
  `--exito-bg`), no acento. El acento marca lo seleccionado ahora mismo; una
  pieza con daños es trabajo ya registrado.
- **Cuidado con `<button>`**: la app lo usa también para superficies clicables
  (tarjetas de vehículo, filas, cajas de total). Por eso el estilo primario se
  limita a `button:not([class])`, `.boton`, `.boton-cta` y `.boton-pequeno`; si
  se aplicara a `button` a secas ganaría por especificidad y pintaría esas
  superficies de negro al pasar el ratón.

## Prohibido

Texto con degradado, franjas de color al lado de una caja, cristal decorativo,
sombras de color, halos de acento en el fondo y cualquier resto del tema neón
"Storm HUD" (eliminado por completo).
