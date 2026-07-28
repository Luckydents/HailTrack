# PDRTrack — sistema visual

Minimalismo de lujo para una herramienta de trabajo. Todo lo de abajo vive en
`src/index.css`; los componentes no llevan colores propios.

## Las tres reglas

1. **El papel es neutro, no crema.** Fondo `#f7f7f6` con croma cero. El calor lo
   pone el acento, nunca el fondo.
2. **La acción primaria es tinta, no oro.** El dorado es la marca, así que se
   reserva para lo activo, lo seleccionado, el foco y los enlaces.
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
| Acento (oro viejo) | `#8a6512` | `#d8b061` |
| Acción primaria | `#1b1c1f` | `#f2f2f1` |

Radios: 12 / 10 / 8 px. Motion: 160 ms de salida (`--dur`), 280 ms para entradas
de pantalla. Tipografía: Geist para todo, Geist Mono para cifras.

## Componentes

- **Botón primario**: tinta sólida, sin sombra ni degradado.
- **Secundario**: superficie + borde; es el que más se repite, así que es el que
  menos grita.
- **Peligro**: texto rojo; el fondo solo aparece al pasar por encima.
- **Enlace**: acento con subrayado fino.
- **Campos y desplegables comparten borde y radio**: un desplegable tiene que
  leerse como un control, no como texto suelto.
- **Tarjetas planas**: borde de 1 px, sin elevación. Al pasar por encima cambia
  el borde, no la altura.

## Prohibido

Texto con degradado, franjas de color al lado de una caja, cristal decorativo,
sombras de color, halos de acento en el fondo y cualquier resto del tema neón
"Storm HUD" (eliminado por completo).
