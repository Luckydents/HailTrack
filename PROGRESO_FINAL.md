# Progreso final — Gestión de temporada (Granizo/Andanar)

## ✅ Todos los cambios implementados (1–14)

**Puntos 1-9 (documento "Cambios previos a IA y despliegue Vercel"):**

| # | Punto | Estado |
|---|---|---|
| 1 | Hora inicio / Hora fin en Datos del coche | ✅ |
| 2 | Capitalización automática (Campaña, Técnico de desmontaje, alta de empresa/taller) | ✅ |
| 3 | Sin solapamiento texto/flecha en desplegables | ✅ |
| 4 | Modal de creación rápida de empresa/taller (todos los campos + % obligatorio) | ✅ |
| 5 | Arquitectura de porcentaje (columna en BD, precedencia empresa→taller, congelado tras edición manual, validación obligatoria) | ✅ |
| 6 | Pantalla de Estadísticas + reordenar navegación | ✅ |
| 7 | Selección múltiple + acciones en lote + filtro por nº factura | ✅ |
| 8 | Totales reordenados (3 filas) con colores exactos | ✅ |
| 9 | Exportar seleccionados a Excel/PDF + columnas nuevas en export | ✅ |

**Puntos 10-14 (Fase 4, esta sesión):**

| # | Punto | Estado |
|---|---|---|
| 10 | Eliminar ficha de coche (con confirmación modal, borra adjuntos y fotos de storage) | ✅ |
| 11 | Bloqueo: no Enviado/Pagado sin Facturado (ficha + acciones en lote) | ✅ |
| 12 | Incremento (1), (2)... en nombres de export (contador en localStorage) | ✅ |
| 13 | Fechas de envío/cobro (`fecha_enviado`, `fecha_pagado`), autorrellenadas y editables | ✅ |
| 14 | Estadísticas → Desglose por empresa (con tiempo medio envío→pago), + modales de confirmación consistentes en empresas/talleres + "Eliminar seleccionados" en lote | ✅ |

Todos probados en el navegador con datos reales, usando coches de prueba desechables para los flujos destructivos (creados y eliminados en la misma sesión, sin dejar rastro en la BD).

## Última sesión

**14 puntos implementados, probados y commiteados en ~3 horas.**

## Próximo paso

1. **GitHub**: crear el repositorio `gestion-de-temporada` y subir el código (pendiente — se quedó a mitad por falta de tiempo en esta sesión; no había GitHub CLI instalado ni credenciales guardadas en esta máquina, así que hace falta decidir el método de autenticación antes de continuar).
2. **Vercel**: desplegar desde el repo de GitHub una vez esté subido.
3. **Fase 5**: reconocimiento de imágenes por IA (API de Claude) — sin empezar todavía.

## Commit hash final

Último commit de código antes de este resumen: `06e4d7f848a812b8f7d4ab2ba29c3411937855b9` — "Modales de confirmacion al eliminar y borrado en lote de coches".

Este archivo (`PROGRESO_FINAL.md`) se añade en el commit inmediatamente posterior: **"Fase completa: 14 puntos implementados y probados. Listo para GitHub + Vercel"** (ver `git log -1` en el repo para el hash exacto).

## URLs y referencias críticas

- **Supabase Project URL:** `https://dacezxccribdhpemtefg.supabase.co`
- **Supabase Anon Key:** `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRhY2V6eGNjcmliZGhwZW10ZWZnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1ODM0NjgsImV4cCI6MjA5OTE1OTQ2OH0.AF6FC6V-nL3_9UFwYjaNZ6J_GjWgqz4qR5Pi69HLaJQ`
  (es la clave pública "anon" de Supabase, pensada para ir en el cliente; la seguridad real la da RLS, no el secreto de esta clave. Aun así, este archivo es solo para uso local — no lo subas a un repo público.)
- **Usuario de prueba (Supabase Auth):** `info@luckydents.com` / `Granizo2026!`
- **Bucket de Storage:** `documentos` (privado; las URLs guardadas en BD son rutas, no URLs públicas — se generan signed URLs al vuelo)
- **Tablas en Supabase:** `coches`, `adjuntos`, `empresas`, `talleres`
- **Migraciones SQL:** `supabase/migrations/0001_init.sql` a `0004_fechas_envio_pago.sql` — todas aplicadas ya en el proyecto de Supabase
- **Stack:** React + Vite + TypeScript, Supabase (BD/Auth/Storage), SheetJS (Excel), jsPDF (PDF)

## Instrucciones para la próxima sesión

1. Abrir el proyecto en `D:\Users\paume\Documents\granizo-app`. Repo local con git, todavía sin remoto de GitHub configurado.
2. Servidor de desarrollo: `.claude/launch.json` → `npm run dev` (puerto 5173, con `autoPort: true` para convivir con otras sesiones del harness en la misma máquina).
3. Variables de entorno en `.env.local` (no está en git): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (valores arriba).
4. **Primer paso pendiente:** decidir cómo autenticar la creación del repo en GitHub (instalar GitHub CLI + login por navegador, o token de acceso personal, o crear el repo vacío manualmente y pasar la URL) y completar `git remote add origin <URL>` + `git push -u origin master`.
5. Después: desplegar a Vercel. Antes de desplegar, actualizar el "Site URL" de Supabase Auth (ahora mismo apunta a `localhost:3000`, heredado de la config por defecto — no bloquea el login por contraseña pero sí los enlaces de confirmación por email).
6. Después de Vercel: Fase 5, reconocimiento de imágenes por IA con la API de Claude.
7. La librería `xlsx` tiene una vulnerabilidad conocida (prototype pollution / ReDoS) pero solo afecta a la *lectura* de archivos no confiables; esta app solo *escribe* con ella. Ya evaluado, no requiere acción.
