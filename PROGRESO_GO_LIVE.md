# Continuar HailTrack Go-Live en otra sesión

**Última actualización:** 11 julio 2026. Esta sesión se quedó sin contexto — continúa aquí.

**Nota:** Claude Code tiene memoria automática de esta sesión guardada aparte (se carga sola en la
siguiente, no hace falta pegar nada). Este archivo es el respaldo humano-legible por si acaso.

## Último commit

```
9704c37 Aplica la paleta cobre del sistema de diseno (colores + sombras)
```

Repo: `github.com/Luckydents/HailTrack` (remote ya actualizado, antes era `gestion-de-temporada`).
Deploy: `hailtrack.vercel.app`, auto-deploy conectado — cada push a `master` despliega solo.

## Contexto: dos frentes en marcha

### 1. FASE 0 (multi-usuario) — ✅ completa
`profiles` con roles, RLS por rol en `coches`/`adjuntos`/`empresas`(ahora `clientes`), auditoría.
Cuenta admin: tú (`info@luckydents.com`). Cuenta de prueba: `pau.mestres.job@gmail.com` /
`TestEmpresaFase0`, rol `empresa`, vinculada a la fila "TEST empresa" (no a Andanar — a propósito,
para no mezclar pruebas con datos reales).

⚠️ **La confirmación por email está DESACTIVADA en Supabase Auth** (se apagó para poder probar
registros sin esperar correos). Decide si la vuelves a activar antes de dar acceso público de verdad.

### 2. Go-Live (`HAILTRACK-GO-LIVE.md`) — plan en `C:\Users\paume\.claude\plans\refactored-mixing-lantern.md`

Pasos 1-6 de 8 completados y verificados en vivo (cada uno con curl contra la API real, no solo
código):

1. ✅ `talleres` → `clientes` (tabla + `coches.taller_id`→`cliente_id` + toda la UI)
2. ✅ `profiles` ampliado: `datos_fiscales`, `logo_url`, `tarifa_hora` (80€/h default), `factor_aluminum/push_to_paint/pegamento` (1.25/0.85/1.15), roles nuevos permitidos: `comercial`, `perito`, `taller` (sin RLS/pantallas propias todavía)
3. ✅ `precio_matriz` (44 filas, guardadas como **horas**, no precio — así una tarifa distinta no necesita su propia copia) + `src/lib/precioMatriz.ts` (interpolación/extrapolación). Verificado: los 44 valores reproducen la tabla del documento exactos.
4. ✅ `presupuestos` + `presupuesto_lineas`, RLS, numeración automática `P-YYYYMMDD-NNN`
5. ✅ `src/pages/PresupuestoForm.tsx` — formulario completo, funciona de verdad (probado: 10 golpes S + aluminio = 132,81€, exacto)
6. ✅ Paleta cobre aplicada (solo cambiando variables CSS en `:root` de `src/index.css`, cero riesgo, ya en producción)

### Pendiente (en este orden sugerido)

7. **PDF de presupuesto** (`exportarPresupuestoPdf.ts`) — layout vertical del mockup en
   `HAILTRACK-GO-LIVE.md` sección 3, con redacción según rol (ocultar tarifa/técnico para un futuro
   rol `taller`). Reutilizar el patrón de `src/lib/exportarPdf.ts` (jsPDF + autoTable).

8. **Lista de presupuestos dentro de la ficha del coche** (`FichaCoche.tsx`) — mismo patrón que
   `GaleriaAdjuntos.tsx`. Badge de `estado`/`trabajo_estado`, checkboxes de
   `esperando_piezas`/`esperando_pintura`, cambio de estado.

9. **Layout sidebar + topbar** (`SISTEMA-DISEÑO-REACT-COMPLETO.md`) — deliberadamente NO empezado.
   Es un cambio estructural que toca el wrapper de todas las páginas (sustituye
   `NavPrincipal.tsx`). El documento da componentes React de ejemplo con `style={}` inline y
   `var(--...)` directamente en objetos JS (**tiene errores de sintaxis reales, no copiar
   literal** — hay que adaptarlo a clases CSS en `index.css`, como el resto de la app, no a
   CSS-in-JS). Hazlo como una pieza aparte y completa, no a medias.

10. **5 cuentas de técnico** — bloqueado en que Pau pase 5 emails reales (los `.test` del
    documento no sirven, Supabase los rechaza). Mapeo ya decidido: Pau sigue admin; técnico 1/2 →
    rol `tecnico` + `empresa_id`=Andanar; comercial → rol `comercial` + `empresa_id`=Andanar;
    "Admin Andanar" → rol `empresa` (no nuestro `admin`, que es "ve todo, todas las empresas") —
    mismo alcance que la cuenta TEST empresa. Confirmar con Pau si "Admin Andanar" debería ver más.

## Método de trabajo (repetir en cada paso)

1. Escribir migración SQL numerada en `supabase/migrations/`, dársela a Pau para pegar en el SQL
   Editor de Supabase.
2. Verificar con curl contra la API real (no fiarse solo del código) — hay tokens de prueba
   (`info@luckydents.com` admin, `pau.mestres.job@gmail.com` empresa) para probar RLS de verdad.
3. `npm run build` limpio.
4. Verificar en el navegador (`preview_start` con el nombre `granizo-app-dev` de
   `.claude/launch.json`).
5. Commit + push (dispara deploy automático en Vercel).

## Credenciales

- Supabase: `https://dacezxccribdhpemtefg.supabase.co` (anon key en `.env.local`, no se duplica aquí)
- Admin: `info@luckydents.com` / `Granizo2026!`
- Test empresa: `pau.mestres.job@gmail.com` / `TestEmpresaFase0`
