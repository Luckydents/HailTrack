# Continuar HailTrack Go-Live en otra sesión

**Última actualización:** 11 julio 2026 (cuentas de técnico creadas, falta vincular rol/empresa).

**Nota:** Claude Code tiene memoria automática de esta sesión guardada aparte (se carga sola en la
siguiente, no hace falta pegar nada). Este archivo es el respaldo humano-legible por si acaso.

## ⚠️ ACCIÓN PENDIENTE DE PAU

1. Pegar `supabase/migrations/0018_profiles_select_mismo_empresa.sql` en el SQL Editor. Sin ella, el
   PDF de un presupuesto creado por otro usuario de tu misma empresa (o visto por un admin) sale sin
   datos del técnico — no rompe nada, solo sale incompleto.
2. Pegar `supabase/migrations/0019_cuentas_go_live.sql` en el SQL Editor. Vincula rol/empresa_id de
   las 3 cuentas de técnico/comercial nuevas (ver credenciales abajo) — sin esto existen como
   usuarios de Auth pero con rol `tecnico` por defecto y sin empresa, no ven nada de Andanar.
3. **`paumestres98@gmail.com` ya existía de antes** (no la creé yo, Pau/Tony dijo "algunos ya están
   creados") y no sé su contraseña — nadie puede verla, ni con acceso admin, Supabase la guarda
   hasheada. Si no la recordáis, hay que resetearla desde el Dashboard de Supabase
   (Authentication → Users → buscar el email → "Send password recovery" o similar).

## Último commit

```
a127e14 Go-live paso 10/10: migracion para vincular las cuentas de tecnico/comercial
```

Repo: `github.com/Luckydents/HailTrack` (remote ya actualizado, antes era `gestion-de-temporada`).
Deploy: `hailtrack.vercel.app`, auto-deploy conectado — cada push a `master` despliega solo.

## Contexto: dos frentes en marcha

### 1. FASE 0 (multi-usuario) — ✅ completa
`profiles` con roles, RLS por rol en `coches`/`adjuntos`/`empresas`(ahora `clientes`), auditoría.
Cuenta admin: tú (`info@luckydents.com`). Cuenta de prueba: `pau.mestres.job@gmail.com` (contraseña
en la sección de credenciales, compartida por chat), rol `empresa`, vinculada a la fila
"TEST empresa" (no a Andanar — a propósito, para no mezclar pruebas con datos reales).

⚠️ **La confirmación por email está DESACTIVADA en Supabase Auth** (se apagó para poder probar
registros sin esperar correos). Decide si la vuelves a activar antes de dar acceso público de verdad.

### 2. Go-Live (`HAILTRACK-GO-LIVE.md`) — plan en `C:\Users\paume\.claude\plans\refactored-mixing-lantern.md`

Pasos 1-9 de 10 completados y verificados en vivo:

1. ✅ `talleres` → `clientes` (tabla + `coches.taller_id`→`cliente_id` + toda la UI)
2. ✅ `profiles` ampliado: `datos_fiscales`, `logo_url`, `tarifa_hora` (80€/h default), `factor_aluminum/push_to_paint/pegamento` (1.25/0.85/1.15), roles nuevos permitidos: `comercial`, `perito`, `taller` (sin RLS/pantallas propias todavía)
3. ✅ `precio_matriz` (44 filas, guardadas como **horas**, no precio — así una tarifa distinta no necesita su propia copia) + `src/lib/precioMatriz.ts` (interpolación/extrapolación). Verificado: los 44 valores reproducen la tabla del documento exactos.
4. ✅ `presupuestos` + `presupuesto_lineas`, RLS, numeración automática `P-YYYYMMDD-NNN`
5. ✅ `src/pages/PresupuestoForm.tsx` — formulario completo, funciona de verdad (probado: 10 golpes S + aluminio = 132,81€, exacto)
6. ✅ Paleta cobre aplicada (solo cambiando variables CSS en `:root` de `src/index.css`, cero riesgo, ya en producción)
7. ✅ `src/lib/exportarPresupuestoPdf.ts` — PDF vertical (logo si existe, datos fiscales, cliente,
   vehículo, desglose por panel, total destacado), con toggle "PDF completo" / "PDF para cliente"
   (oculta tarifa y datos del técnico). Migración `0018` añadida para que el PDF pueda leer el
   perfil del técnico que creó el presupuesto aunque lo exporte otro usuario — **pendiente de que
   Pau la pegue en el SQL Editor**, ver aviso arriba.
8. ✅ `src/components/ListaPresupuestos.tsx`, montado en `FichaCoche.tsx` — badge de
   `estado`/`trabajo_estado`, checkboxes de piezas/pintura editables, botones de PDF, borrado con
   confirmación. Verificado en vivo: crear, cambiar estado (persiste tras recargar), ambos PDF, y
   borrar, todo sin errores de consola.

9. ✅ **Layout sidebar + topbar** (`SISTEMA-DISEÑO-REACT-COMPLETO.md`) — `Sidebar.tsx` + `Topbar.tsx`,
   montados una sola vez vía `AppShell.tsx` desde `RutaProtegida.tsx` (antes cada página de nivel
   superior montaba su propio `NavPrincipal`; ahora centralizado, así `FichaCoche`/`PresupuestoForm`
   ganan navegación de escritorio que antes no tenían). El sidebar/topbar solo se muestra a partir de
   1024px — por debajo se sigue mostrando el `NavPrincipal` horizontal de siempre, intacto, porque los
   técnicos usan la app sobre todo desde el móvil en el taller. `MenuUsuario` ahora muestra un avatar
   con la inicial del usuario en degradado cobre. El documento adaptado a clases CSS, no al `style={}`
   inline con errores de sintaxis que traía literalmente. **No incluido a propósito:** el
   Dashboard/StatsGrid/Card-con-header de ejemplo del documento — asumen páginas y datos
   ("presupuestos recientes", "en reparación") que hoy no existen como tales; se hará cuando haya una
   página real que lo pida, no como maqueta vacía.

10. 🔶 **Cuentas de técnico** — Tony pasó 4 emails: `pau.mestres.job@gmail.com` (ya era TEST
    empresa — decisión de Pau: **no** se repurpose como "Admin Andanar", se deja tal cual, misma
    cuenta sirve para ambos propósitos), `paumestres98@gmail.com`, `luxorpdr@gmail.com`,
    `paumestres17@gmail.com`. Probé el registro de los 3 últimos vía la API (anon key):
    - `paumestres98@gmail.com` → ya existía (creada por Pau/Tony antes de esta sesión, contraseña
      desconocida, ver aviso arriba).
    - `luxorpdr@gmail.com` → creada nueva, contraseña compartida por chat (no se guarda en el repo).
    - `paumestres17@gmail.com` → creada nueva, contraseña compartida por chat (no se guarda en el repo).

    Migración `0019` (pendiente de pegar, ver aviso arriba) vincula: `paumestres98`→técnico +
    Andanar, `luxorpdr`→técnico + Andanar, `paumestres17`→comercial + Andanar. Nombres puestos como
    placeholder ("Técnico 1"/"Técnico 2"/"Comercial Andanar") — cada uno puede cambiarlo en
    "Mi perfil" cuando entre por primera vez. No se creó ninguna cuenta "Admin Andanar" separada
    (se usa TEST empresa para ese rol, por decisión de Pau).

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

⚠️ Las contraseñas reales NO se guardan en este archivo (ni en ningún archivo del repo) — se
comparten solo por chat, para no dejar credenciales en texto plano en el control de versiones.

- Supabase: `https://dacezxccribdhpemtefg.supabase.co` (anon key en `.env.local`, no se duplica aquí)
- Admin: `info@luckydents.com` (contraseña compartida por chat)
- Test empresa (también hace de "Admin Andanar"): `pau.mestres.job@gmail.com` (contraseña compartida por chat)
- Técnico 1 (Andanar): `paumestres98@gmail.com` — contraseña desconocida, ver aviso arriba
- Técnico 2 (Andanar): `luxorpdr@gmail.com` (contraseña compartida por chat)
- Comercial (Andanar): `paumestres17@gmail.com` (contraseña compartida por chat)
