# Blindaje de seguridad — diseño

Fecha: 2026-07-29

## Objetivo

Que nadie de fuera pueda entrar en la app ni alcanzar ningún dato, que ningún
usuario con cuenta pueda alcanzar datos de otro, y que los endpoints propios
resistan el abuso automatizado.

## Punto de partida

Dos auditorías previas (19 y 21 de julio) dejaron aplicado: rate limiting en los
tres endpoints, cabeceras CSP/HSTS/X-Frame/nosniff/Referrer/Permissions en
`vercel.json`, CORS con allowlist en las Edge Functions, validación con zod, y el
aislamiento RLS entre usuarios verificado.

Lo verificado de nuevo el 29 de julio, antes de escribir esta spec:

- **Inyección SQL: sin superficie.** Todo el acceso a datos pasa por PostgREST y
  `supabase-js`, que parametriza. Cero concatenación de SQL en el código. Ninguna
  función de base de datos usa `EXECUTE format` ni SQL dinámico.
- **XSS: sin sumideros.** No hay `dangerouslySetInnerHTML`, `eval` ni
  `new Function` en `src/`, `api/` ni `supabase/functions/`.
- **Escalada de privilegios: cubierta.** El trigger `proteger_rol_profiles`
  impide que un usuario cambie su propio `rol` o `empresa_id` salvo que sea admin.
- **Aislamiento en tablas: correcto.** Ejecutando como dos usuarios reales
  (`set role authenticated` con su JWT), cero filas ajenas en `clientes`,
  `empresas`, `campanas`, `servicios`, `descuentos`, `reparaciones` y
  `presupuestos`.
- **Avisos de Supabase:** 84, los mismos analizados el 21 de julio. 82 son
  "SECURITY DEFINER ejecutable" (defensa en profundidad, no vulnerabilidad),
  1 es `rate_limits` con RLS sin policy (intencional, solo se usa vía RPC) y
  1 es protección de contraseñas filtradas, exclusiva del plan de pago.

## Hallazgos que motivan este trabajo

### H1 — Registro público abierto y sin confirmación (crítico)

`disable_signup = false` y, desde el 29 de julio, `mailer_autoconfirm = true`.
Cualquiera puede crearse una cuenta en www.pdrtrack.com con un correo que no es
suyo y entrar en la interfaz al instante. No ve datos ajenos (la RLS aguanta),
pero está dentro y consume el proyecto.

`mailer_autoconfirm` se activó ese mismo día para desbloquear el alta de
usuarios, que moría con `429 over_email_send_rate_limit` porque el proyecto no
tiene SMTP propio y el mailer integrado solo permite 2 envíos por hora.

### H2 — Storage compartido entre todos los usuarios (crítico)

El bucket `documentos` no es público, así que de fuera no se alcanza. Pero su
única política es:

```sql
bucket_id = 'documentos' AND auth.uid() IS NOT NULL   -- para ALL
```

Estar autenticado es la única condición. Cualquier usuario puede **listar el
bucket entero** (52 objetos: fotos de golpes, fotos de vehículos, PDFs de
presupuestos de otras empresas, logos), descargar cualquier archivo,
sobrescribirlo y borrarlo. Las tablas están aisladas; el Storage no.

### H3 — Sin defensa contra abuso sostenido

Hay rate limiting (429) pero no hay bloqueo: quien lo supera puede seguir
intentándolo indefinidamente, solo que más despacio. Afecta sobre todo a
`extraer-datos-coche`, que llama a la API de pago de Anthropic.

## Modelo de amenaza

**El extraño sin cuenta.** Hoy entra por el registro público (H1). Cerrado eso,
no le queda superficie: las tablas exigen `auth.uid()`, el bucket no es público y
los endpoints propios validan con zod y limitan por IP.

**El usuario con cuenta que fisgonea.** Contra las tablas no puede (verificado).
Contra el Storage sí puede hoy (H2).

**El automatizado.** Fuerza bruta y abuso del endpoint de pago (H3).

**Fuera de alcance, explícitamente:** ataques a la infraestructura de Supabase o
Vercel; un usuario legítimo que filtra sus propios datos; el robo de un
dispositivo con sesión abierta; y la fuerza bruta contra el login, que va directa
a `*.supabase.co` sin pasar por código nuestro y solo se podría frenar con
Cloudflare delante o con un plan de pago de Supabase.

## Decisiones tomadas

| Decisión | Elegido | Descartado |
|---|---|---|
| Registro público | Cerrarlo del todo | Códigos de invitación; registro en cuarentena |
| Alta de técnicos y empresas | Pantalla Usuarios solo para admin | Panel de Supabase a mano; que las empresas creen técnicos |
| Storage | Migrar rutas a `<usuarioId>/…` | Política sobre las rutas actuales; separar por buckets |
| Baneo por IP | Propio, en los endpoints propios | Cloudflare delante; solo endurecer límites |
| Visibilidad entre colaboradores | **Idéntica a la actual** | Cualquier variación, por simple que fuera |

## Diseño

### 1. Cerrar el registro

- `disable_signup = true` en la configuración de Auth del proyecto.
- `Login.tsx` pierde el modo `signup`: quedan entrar y recuperar contraseña. Se
  retiran el estado, los campos de nombre y confirmación, y el enlace de cambio
  de modo.
- `mailer_autoconfirm` se queda en `true`. Ya no es un riesgo: sin registro
  público, las cuentas solo nacen desde el servidor, que ya las crea confirmadas
  a propósito.

### 2. Pantalla Usuarios (solo admin)

Edge Function nueva `crear-usuario`:

- comprueba con la clave de servicio que quien llama tiene `rol = 'admin'`
  (nunca se confía en lo que diga el cliente),
- crea la cuenta con `email_confirm: true` y contraseña temporal aleatoria,
  marcando `must_change_password`,
- fija el rol en `profiles` **desde el servidor**; el rol no se lee jamás de los
  metadatos del usuario, que los controla quien se registra,
- devuelve la contraseña temporal con `Cache-Control: no-store`,
- pasa por el rate limit y por el bloqueo de IP como el resto.

Pantalla `/usuarios`, visible solo con `rol = 'admin'`, con la ruta protegida
igual que `/facturas`: lista las cuentas (reutiliza `listar_usuarios()`), crea
cuentas de cualquier rol y muestra la contraseña temporal una sola vez. Incluye
el desbloqueo manual de IPs de la sección 4.

Peritos y clientes siguen creándose donde ya se crean, sin cambios.

### 3. Storage por usuario

**Convención de rutas.** El primer segmento es el id del dueño; el id del
vehículo se conserva detrás, porque es lo que permite decidir la lectura:

```
<usuarioId>/presupuestos/<vehiculoId>/golpes/<lineaId>/foto1.png
<usuarioId>/reparaciones/<vehiculoId>/frontal.jpg
<usuarioId>/adjuntos/<vehiculoId>/<categoria>/<id>.jpeg
<usuarioId>/perfiles/logo.png
```

**Escritura y borrado:** solo dentro de la carpeta propia
(`split_part(name,'/',1) = auth.uid()::text`). Quien sube un archivo lo sube bajo
su id, así que un técnico colaborador con permiso de edición sigue pudiendo
adjuntar fotos a una reparación compartida: el archivo cae en su carpeta y lo
localiza el id de vehículo de la ruta.

**Lectura: la decide la RLS que ya existe, no el Storage.** Función
`puede_leer_archivo(name text)`, **SECURITY INVOKER** — con `SECURITY DEFINER`
saltaría la RLS y abriría justo lo que se quiere cerrar:

```
dueño = auth.uid()
or es_admin()
or (tipo = 'perfiles' and exists (select 1 from profiles p where p.id = dueño))
or exists (select 1 from vehiculos    v where v.id = vehiculoId)
or exists (select 1 from reparaciones r where r.vehiculo_id = vehiculoId)
or exists (select 1 from presupuestos p where p.vehiculo_id = vehiculoId)
```

Las subconsultas corren bajo la RLS de quien pregunta: devuelven fila solo si esa
persona ya podía ver ese vehículo, esa reparación o ese presupuesto en la app. Se
consultan las tres porque el reparto entre técnico, empresa colaboradora, segundo
técnico y cliente vive en `reparaciones` y `presupuestos`, no en `vehiculos`. El
logo de un colaborador se sigue viendo porque `profiles` ya expone a la
contraparte de una colaboración confirmada.

Resultado: **quién ve qué archivo no cambia respecto a hoy**, y sigue el mismo
camino que las tablas si mañana cambian esas reglas.

Índices nuevos en `reparaciones.vehiculo_id` y `presupuestos.vehiculo_id`, que
pasan a consultarse en cada acceso a archivo.

**Migración.** Orden estricto, sin cambiar la política hasta el final:

1. Inventario de los 52 objetos y de las catorce columnas que guardan rutas,
   consultadas del esquema (`column_name like '%_url' or like '%_path'`):
   - `adjuntos.archivo_url`
   - `presupuesto_lineas.foto1_url`, `foto2_url`, `video_url`
   - `presupuestos.pdf_origen_url`, `pdf_path`
   - `profiles.logo_url`
   - `reparaciones.foto_frontal_url`, `foto_trasera_url`, `foto_bastidor_url`,
     `presupuesto_url`
   - `vehiculos.foto_frontal_url`, `foto_trasera_url`, `foto_bastidor_url`
2. Por cada objeto: copiar a la ruta nueva, verificar que la copia existe y
   pesa lo mismo, actualizar la columna, y solo entonces borrar el original.
3. Repetir el inventario: debe dar cero rutas con el formato viejo.
4. Sustituir la política del bucket.

El código que construye rutas (`storage.ts` y sus llamadores) pasa a anteponer el
id del usuario. Se corrige en el mismo cambio para no dejar rutas mixtas.

### 4. Baneo por IP

Tabla `bloqueos_ip (ip, motivo, hasta, creado_en)` y dos RPC en la misma línea
que `consumir_rate_limit`: `ip_bloqueada(ip)` y `registrar_abuso(ip, motivo)`.

Disparadores:

- superar el rate limit 3 veces en 15 minutos,
- 5 cuerpos rechazados por zod seguidos.

Duración creciente por reincidencia: 15 minutos → 1 hora → 24 horas. Respuesta
`403` seca, sin explicar el motivo. Consultan el bloqueo antes de hacer nada los
cinco endpoints propios: `api/extraer-datos-coche`,
`api/extraer-presupuesto-pdf`, `invitar-cliente`, `invitar-perito` y el nuevo
`crear-usuario`. Desbloqueo manual desde la pantalla Usuarios.

Límites asumidos: la IP llega en `x-forwarded-for` y es falsificable para quien
no pase por Vercel; y el login de Supabase queda fuera.

### 5. Verificación

Ninguna afirmación sin prueba ejecutada:

| Qué | Prueba | Resultado esperado |
|---|---|---|
| Registro cerrado | POST a `/auth/v1/signup` con la clave anon | error, cuenta no creada |
| Login intacto | entrar con una cuenta existente | entra |
| Alta desde admin | crear un técnico desde Usuarios | cuenta creada, rol correcto, temporal mostrada |
| Alta no-admin | llamar a `crear-usuario` con un técnico | 403 |
| Storage propio | listar el bucket como usuario normal | solo sus archivos |
| Storage ajeno | pedir un archivo de un tercero | denegado |
| **Storage compartido** | **técnico pide una foto de la reparación que le asignaron** | **la ve** |
| **Storage no compartido** | **ese mismo técnico pide otra foto de esa empresa** | **denegada** |
| Logo de colaborador | pedir el logo de la contraparte | lo ve |
| Escritura ajena | subir a la carpeta de otro | denegada |
| Baneo | superar el límite 3 veces | 403 y fila en `bloqueos_ip` |
| Caducidad | esperar la ventana | vuelve a responder |

Las pruebas de RLS se ejecutan como usuario real (`set role authenticated` con su
JWT), no como service role.

## Objetos huérfanos del bucket

De los 52 objetos del bucket, **solo 25 están referenciados** por alguna de las
catorce columnas. Los otros 27 son restos de presupuestos editados y de fichas
borradas cuya limpieza de archivos falló en su día.

La migración recorre columnas, así que no los toca: se quedan con el formato
viejo. **Decisión de Pau (30 jul 2026): se dejan, no se purgan.** Bajo la
política nueva quedan ilegibles para todo el mundo salvo admin, porque su primer
segmento no es un id de usuario y su tercer segmento no es un id de vehículo, así
que ninguna de las comprobaciones de `puede_leer_archivo` los alcanza. La
verificación de la sección 5 lo comprueba explícitamente.

En consecuencia, la puerta de la migración no es "cero rutas viejas" sino **cero
rutas viejas referenciadas**.

## Riesgos

- **La migración de rutas es el punto delicado.** Si se queda a medias, se rompen
  fotos y PDFs ya emitidos. Por eso copia-verifica-borra por objeto y la política
  se cambia al final, con el inventario en cero.
- **Cerrar el registro deja a técnicos y empresas sin vía de alta** hasta que la
  pantalla Usuarios esté en producción. Las dos cosas van juntas: no se cierra el
  registro antes de que exista la alternativa.
- **El baneo por IP puede afectar a un usuario legítimo** detrás de una IP
  compartida. Por eso empieza en 15 minutos y hay desbloqueo manual.
