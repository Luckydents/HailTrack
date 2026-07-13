# Rediseño minimalista y elegante de HailTrack

## Contexto

HailTrack es una app real en producción (gestión de reparaciones de granizo, usada por técnicos en taller, principalmente desde móvil). Tiene un sistema de diseño ya montado en `src/index.css` (~1370 líneas) con tokens CSS (`--text`, `--bg`, `--accent`, etc.), tema claro/oscuro conmutable (`src/lib/tema.ts`, atributo `data-tema`), y layout de sidebar fijo en escritorio / cajón deslizante en móvil.

Verificado: ningún componente `.tsx` usa colores hardcodeados — toda la capa visual vive en `index.css`. Esto reduce drásticamente el alcance real del cambio.

## Objetivo

Rediseño visual minimalista y elegante de toda la aplicación, cambiando la paleta de marca (acento cobre → grafito + petróleo) y refinando sombras, radios y jerarquía tipográfica. Sin tocar funcionalidad, lógica ni estructura JSX.

## Alcance

- **Incluye:** `src/index.css` completo (tokens de tema claro/oscuro + reglas de componentes que usan color/sombra/radio), y cualquier ajuste puntual en `src/lib/tema.ts` si hiciera falta un token nuevo.
- **Excluye:** JSX, lógica de componentes, estructura de layout, nombres de clases, comportamiento. Aplica a las 20+ páginas/componentes de golpe, en una sola pasada, porque todo el cambio está centralizado en el CSS global.

## Diseño

### 1. Paleta

Se sustituye el acento cobre (`#c0722e`) por un esquema grafito + petróleo, manteniendo la misma estructura de tokens (mismo nombre de variable, mismo rol) para no romper ningún selector existente.

**Tema claro:**
```css
--text: #18181b;
--text-suave: #63636b;
--text-muted: #9b9ba3;
--bg: #fafafa;
--bg-terciario: #f2f2f3;
--tarjeta-bg: #ffffff;
--border: #e4e4e7;
--border-suave: #ececee;
--accent: #17505c;
--accent-hover: #103a43;
--accent-texto: #ffffff;
--accent-bg: #eef5f5;
--accent-border: rgba(23, 80, 92, 0.18);
```

**Tema oscuro** (aplica también como fallback en `prefers-color-scheme: dark`, igual que hoy):
```css
--text: #f2f2f3;
--text-suave: #a3a3ab;
--text-muted: #6b6b73;
--bg: #131316;
--bg-terciario: #1a1a1e;
--tarjeta-bg: #1c1c20;
--border: #2c2c31;
--border-suave: #232327;
--accent: #4fa8ae;
--accent-hover: #63b8be;
--accent-texto: #0d1f1f;
--accent-bg: rgba(79, 168, 174, 0.12);
--accent-border: rgba(79, 168, 174, 0.28);
```

**Semánticos** (`--exito`, `--alerta`, `--error`, `--info`): se mantienen conceptualmente, con ligero ajuste de saturación para no chocar con el grafito de fondo. Valores de referencia:
```css
--exito: #15803d;
--alerta: #b45309;
--error: #dc2626;
--info: #2563eb;
```
(en oscuro, aclarar ligeramente cada uno para contraste, siguiendo el mismo patrón que ya existe hoy entre claro/oscuro).

### 2. Sombras, bordes, radios

- Quitar `--sombra-accent` como sombra coloreada en botones primarios y en el avatar de usuario (`.boton-icono-usuario`) — no encaja con el look minimalista. Los botones primarios pasan a apoyarse solo en el color de fondo, sin sombra, o con `--sombra-sm` neutra si se necesita algo de profundidad.
- `--sombra-sm` y `--sombra-md` se mantienen como sombras neutras muy sutiles (bajar opacidad ligeramente respecto a los valores actuales).
- Unificar la escala de `border-radius` que hoy está dispersa (6/8/10/12px sin criterio claro) a una escala consistente: `6px` (elementos pequeños: badges, chips, inputs pequeños), `8px` (inputs, botones), `12px` (tarjetas, modales), `999px` (píldoras).

### 3. Tipografía y jerarquía

- Se mantiene la pila `system-ui` actual (sin cargar fuente web nueva).
- Revisar pesos: reducir uso indiscriminado de `font-weight: 600/700` en elementos secundarios (legends, labels, badges) para dar más aire visual; reservar el peso fuerte para títulos y precios destacados.
- `h1` y títulos de sección ganan algo de `letter-spacing` negativo sutil, consistente con el estilo ya usado en `.sidebar-logo`.

### 4. Limpieza de colores hardcodeados (dentro del alcance porque bloquea el rediseño)

`.barra-totales` tiene bloques de color fijos en hex (`#d4edda`, `#b7dfc2`, `#155724`, `#ffe8cc`, `#ffcc80`, `#e65100`, `#f8d7da`, `#f1aeb5`, `#842029`, `#e9ecef`, `#ced4da`, `#495057`) que no usan tokens y por tanto no respetan el tema oscuro ni la nueva paleta. Se migran a `color-mix()` sobre los tokens semánticos existentes (`--exito`, `--alerta`, `--error`, `--text-suave`), siguiendo el mismo patrón que ya usan `.badge-exito`, `.badge-alerta`, etc.

### 5. Fuera de alcance

- Sin cambios en JSX, componentes, rutas, lógica de negocio.
- Sin cambios de nombres de clases CSS (para no romper referencias en `.tsx`).
- Sin cambios de layout/estructura (sidebar, cajón móvil, grids) — solo su piel visual (color, sombra, radio).

## Validación

- Revisión visual manual en `npm run dev`: login, shell (sidebar desktop + cajón móvil), lista de reparaciones, ficha de reparación/presupuesto, modales, ajustes/perfil — en tema claro y oscuro.
- Confirmar que ningún selector CSS cambia de nombre (evita regresiones de estilos no aplicados).
- Confirmar contraste de texto sobre `--accent` y sobre `--bg` en ambos temas (accesibilidad básica AA).
