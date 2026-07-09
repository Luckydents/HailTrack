# Progreso — Gestión de temporada (Granizo/Andanar)

## Estado de los 9 puntos del documento "Cambios previos a IA y despliegue Vercel"

| # | Punto | Estado |
|---|---|---|
| 1 | Hora inicio / Hora fin en Datos del coche | ✅ Hecho |
| 2 | Capitalización automática (Campaña, Técnico de desmontaje, alta de empresa/taller) | ✅ Hecho |
| 3 | Sin solapamiento texto/flecha en desplegables | ✅ Hecho |
| 4 | Modal de creación rápida de empresa/taller (todos los campos + % obligatorio) | ✅ Hecho |
| 5 | Arquitectura de porcentaje (columna en BD, precedencia empresa→taller, congelado tras edición manual, validación obligatoria) | ✅ Hecho |
| 6 | Pantalla de Estadísticas + reordenar navegación | ✅ Hecho |
| 7 | Selección múltiple + acciones en lote + filtro por nº factura | ✅ Hecho |
| 8 | Totales reordenados (3 filas) con colores exactos | ✅ Hecho |
| 9 | Exportar seleccionados a Excel/PDF + columnas nuevas en export | ✅ Hecho |

Todos los puntos fueron probados en el navegador con datos reales (no simulados) durante la sesión, incluyendo casos límite (bloqueo por "sin presupuesto", congelado de porcentaje manual, cálculos de estadísticas con horas reales). No quedan datos de prueba en la base de datos.

## Fase 4 — Cambios previos a Vercel (completada)

| # | Cambio | Estado |
|---|---|---|
| 1 | Eliminar ficha de coche (con confirmación, borra adjuntos/fotos de storage) | ✅ Hecho |
| 2 | Bloqueo: no Enviado/Pagado sin Facturado (ficha + lote) | ✅ Hecho |
| 3 | Incremento (1), (2)... en nombres de export (contador en localStorage, ver nota abajo) | ✅ Hecho |
| 4 | Fechas de envío/cobro (`fecha_enviado`, `fecha_pagado`), autorrellenadas y editables | ✅ Hecho |
| 5 | Estadísticas → Desglose por empresa (con tiempo medio envío→pago) | ✅ Hecho |

Todos probados en el navegador con datos reales (creación, guardado, bloqueo, borrado y desglose de una ficha de prueba desechable, luego eliminada).

**Nota sobre el punto 3:** un navegador no puede leer el contenido de la carpeta de Descargas por seguridad. Se decidió (con el usuario) usar un contador en `localStorage` (`src/lib/nombreArchivo.ts`) que numera cada export sucesivo en ese navegador, en vez de comprobar archivos reales en disco.

**Archivos nuevos:** `src/lib/nombreArchivo.ts`, `supabase/migrations/0004_fechas_envio_pago.sql`
**Archivos modificados:** `src/lib/tipos.ts`, `src/lib/fechas.ts`, `src/lib/estadisticas.ts`, `src/lib/exportarExcel.ts`, `src/lib/exportarPdf.ts`, `src/pages/FichaCoche.tsx`, `src/pages/ListaCoches.tsx`, `src/pages/Estadisticas.tsx`, `src/index.css`, `vite.config.ts` (lee `PORT` del entorno para el preview del harness), `.claude/launch.json` (`autoPort: true`)

Migración `0004_fechas_envio_pago.sql` ya aplicada por el usuario en el SQL Editor de Supabase.

## Último commit

```
ad85008
Fase 4: eliminar coche, bloqueo facturado, incremento de exports, fechas envio/pago y estadisticas por empresa
```

Repositorio **local únicamente** — todavía no está conectado a GitHub (ver sección "Pendientes").

## Archivos creados o modificados en esta sesión (puntos 1-9)

**Nuevos:**
- `src/lib/texto.ts` — capitalización automática (Punto 2)
- `src/lib/fechas.ts` — conversión datetime-local ↔ timestamptz (Punto 1)
- `src/lib/estadisticas.ts` — cálculo de medias de facturación (Punto 6)
- `src/pages/Estadisticas.tsx` — pantalla nueva (Punto 6)
- `src/components/Modal.tsx` — modal genérico vía React Portal (Punto 4)
- `src/components/CamposEntidad.tsx` — campos de empresa/taller compartidos (Punto 4)
- `src/lib/exportarPdf.ts` — exportación a PDF con jsPDF (Punto 9)
- `supabase/migrations/0003_hora_y_porcentaje.sql` — migración SQL (Puntos 1 y 5)

**Modificados:**
- `src/lib/tipos.ts` — `hora_inicio`/`hora_fin` en Coche, `porcentaje` en Entidad
- `src/pages/FichaCoche.tsx` — campos de hora, capitalización, porcentaje movido a Datos generales + lógica de precedencia
- `src/components/SelectorEntidad.tsx` — abre el Modal en vez de mini-formulario inline
- `src/components/GestionEntidades.tsx` — campo porcentaje obligatorio, reutiliza CamposEntidad
- `src/pages/ListaCoches.tsx` — checkboxes, acciones en lote, filtro por nº factura, totales reordenados, botones de exportación
- `src/lib/exportarExcel.ts` — columnas hora_inicio/hora_fin, reutiliza tipo `Totales`
- `src/lib/calculo.ts` — función `calcularTotales` extraída y reutilizable
- `src/App.tsx` — ruta `/estadisticas`
- `src/components/NavPrincipal.tsx` — orden: Coches → Estadísticas → Empresas → Talleres
- `src/index.css` — estilos del modal, barra de acciones en lote, colores de totales, padding de selects, grids responsivos

**Dependencias nuevas instaladas:** `jspdf`, `jspdf-autotable`

## Cómo continuar en una nueva sesión

1. Abrir el proyecto en `D:\Users\paume\Documents\granizo-app`.
2. El servidor de desarrollo se lanza con la configuración en `.claude/launch.json` (`npm run dev`; `autoPort: true` y `vite.config.ts` leen `PORT` del entorno para convivir con otras sesiones del harness en la misma máquina).
3. Variables de entorno ya configuradas en `.env.local` (no está en git, revisar que exista): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
4. Pendiente explícito del usuario tras este documento: **extracción de datos por IA con la API de Claude** y **despliegue a Vercel**.
5. Antes de desplegar a Vercel: hay que actualizar el "Site URL" de Supabase Auth (ahora mismo apunta a `localhost:3000`, heredado de la config por defecto — no bloquea el login por contraseña pero sí los enlaces de confirmación por email).
6. Si se quiere subir a GitHub: el repo local ya existe con el commit inicial. Falta crear el repositorio remoto y hacer:
   ```
   git remote add origin <URL-del-repo>
   git push -u origin master
   ```
7. La librería `xlsx` tiene una vulnerabilidad conocida (prototype pollution / ReDoS) pero solo afecta a la *lectura* de archivos no confiables; esta app solo *escribe* con ella, así que no aplica. Ya evaluado, no requiere acción.

## URLs y referencias críticas

- **Supabase Project URL:** `https://dacezxccribdhpemtefg.supabase.co`
- **Supabase Anon Key:** ver `.env.local` (no se duplica aquí a propósito)
- **Usuario de prueba (Supabase Auth):** `info@luckydents.com` / `Granizo2026!`
- **Bucket de Storage:** `documentos` (privado; las URLs guardadas en BD son rutas, no URLs públicas — se generan signed URLs al vuelo)
- **Tablas en Supabase:** `coches`, `adjuntos`, `empresas`, `talleres`
- **Migraciones SQL:** `supabase/migrations/0001_init.sql`, `0002_storage_policies.sql`, `0003_hora_y_porcentaje.sql`, `0004_fechas_envio_pago.sql` — todas ya aplicadas en el proyecto de Supabase
- **Stack:** React + Vite + TypeScript, Supabase (BD/Auth/Storage), SheetJS (Excel), jsPDF (PDF)
