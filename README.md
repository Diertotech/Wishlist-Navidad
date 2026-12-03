# Family Wishlist

Una app web instalable (PWA) para que la familia anote los regalos que quiere y todos vean las listas de todos. Funciona en iPhone y Android sin App Store, sin cuentas y sin contraseñas individuales.

**Cómo la usa la familia:**
1. Abre el enlace y escribe el **código familiar** (solo la primera vez en cada teléfono).
2. Toca **su nombre** para indicar quién es (solo la primera vez).
3. Ve las cuatro tarjetas, entra a cualquiera para ver la lista y en la suya usa **Agregar regalo**: nombre (obligatorio), enlace y nota (opcionales). Al pegar un enlace aparece sola la foto del producto.

Las capturas están en [`docs/`](docs/).

## Cómo funciona

```
PWA Vue (Cloudflare Pages)
   │  sesión anónima de Supabase Auth (una por teléfono, invisible)
   ├─► Edge Function join-family ── valida el código ──► Postgres: family_access
   └─► API de Supabase ─► Postgres con RLS ◄─ Realtime (cambios en vivo)
```

- Cada teléfono recibe una sesión **anónima** de Supabase. Sin el código familiar esa sesión no puede leer nada.
- El código se verifica **en el servidor** contra un hash bcrypt guardado en un esquema privado. Hay límite de intentos (5 por teléfono, 10 por IP y 50 en total cada 15 minutos).
- Al elegir "quién soy", el teléfono queda **vinculado a ese integrante en la base de datos**. Las reglas RLS solo dejan escribir en la lista del integrante vinculado, así que no depende de lo que muestre la pantalla. Ese vínculo solo lo puede cambiar el administrador.
- Las fotos familiares van en un bucket **privado** y solo se entregan con URLs firmadas a teléfonos autorizados.

### Decisiones respecto a la especificación

| Tema | Especificación | Implementado | Motivo |
|---|---|---|---|
| Quién edita | Los 4 dispositivos editan todas las listas (por confirmar) | Cada uno edita **solo su lista**; todos ven todas | Pedido explícito: evitar que alguien modifique por accidente la lista de otro. Se hizo con vinculación segura teléfono→integrante, como pide la nota de la sección 6 |
| Contraseñas individuales | No | No. Solo el código familiar y elegir "quién soy" una vez | Más simple para adultos mayores |
| Foto desde el enlace | Fuera del MVP | Incluida y desactivable (`LINK_PREVIEW` en `src/config/family.js`) | Pedido explícito. La foto la obtiene microlink.io desde el navegador; nuestro servidor nunca descarga URLs, así que no hay riesgo de SSRF |

## Puesta en marcha

### 1. Supabase (una vez)

1. Crea un proyecto en [supabase.com](https://supabase.com) (plan gratuito).
2. **SQL Editor** → pega y ejecuta, en orden, `supabase/migrations/20261202000001_schema.sql` y `supabase/migrations/20261203000002_gift_photos.sql` (fotos propias de los regalos, en un bucket privado `gift-photos`). Si el editor avisa de "destructive operations" o RLS, elige **Run and enable RLS**.
3. Abre `supabase/seed.example.sql` y cambia dos cosas:
   - El **código familiar**: que sea largo y difícil de adivinar, por ejemplo cuatro palabras al azar y un número (`pino-luna-cometa-7342`). Se compara sin importar mayúsculas ni espacios en los extremos.
   - `'Yo'` por **tu nombre**, porque los demás verán esa etiqueta.

   Después ejecútalo en el SQL Editor. **No subas a GitHub el seed con el código real.**
4. **Authentication → Sign In / Providers** → activa **Allow anonymous sign-ins**. Opcional pero recomendado: activa Cloudflare Turnstile o CAPTCHA para ese endpoint.
5. **Edge Function**. Con la [CLI de Supabase](https://supabase.com/docs/guides/cli):
   ```bash
   supabase login
   supabase link --project-ref TU_PROJECT_REF
   supabase functions deploy join-family --no-verify-jwt
   ```
   La función verifica el JWT internamente. Sin CLI: **Edge Functions → Deploy a new function → Via Editor**, con el nombre `join-family`, pega `supabase/functions/join-family/index.ts` y desactiva "Enforce JWT verification".
   Recomendado una vez que tengas el dominio: **Edge Functions → Secrets** → `ALLOWED_ORIGINS=https://family-wishlist.pages.dev`.
6. **Realtime**: la migración ya agrega la tabla `gifts` a la publicación. Compruébalo en **Database → Publications → supabase_realtime**.

### 2. Probar en tu computador

```bash
cp .env.example .env.local     # completa URL y clave publicable (Project Settings → API)
npm install
npm run dev                    # http://localhost:5173
npm run build && npm run preview
```

### 3. Publicar en Cloudflare Pages

1. Sube este proyecto a un repositorio **privado** de GitHub. `.gitignore` ya excluye `.env.local`.
2. En Cloudflare: **Workers & Pages → Create → Pages → Connect to Git** y elige el repositorio.
3. Configuración del build:
   - Build command: `npm run build`
   - Output directory: `dist`
   - Variables de entorno: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` y `NODE_VERSION=22`
4. Nombra el proyecto `family-wishlist` para obtener `family-wishlist.pages.dev`, si el nombre está libre.

### 4. Instalar en los teléfonos

- **iPhone:** abre el enlace en **Safari** → botón **Compartir** → **Agregar a pantalla de inicio** → **Agregar**. Abre la app **desde el ícono** y escribe el código ahí. En iPhone, Safari y la app instalada no comparten la sesión, así que el código se pide dentro de la app.
- **Android:** abre el enlace en **Chrome** → menú ⋮ → **Instalar aplicación** (o **Agregar a pantalla principal**).

Comparte el enlace y el código por un chat familiar privado.

## Administración

Los comandos están al final de `supabase/seed.example.sql`:
- ver los teléfonos autorizados y a quién están vinculados;
- corregir un teléfono que eligió a la persona equivocada;
- revocar un teléfono perdido;
- rotar el código familiar (no revoca los teléfonos ya autorizados; hay que revocarlos aparte);
- asignar fotos.

**Fotos familiares:** en **Storage → avatars** crea una carpeta con el `id` de la familia (`select id from families`), sube ahí las fotos y asigna cada una con `update members set avatar_path = '<family_id>/mama.jpg' where display_name = 'Mamá';`. Mientras no haya foto se muestra un círculo de color con la inicial.

## Límites del plan gratuito (diciembre 2026)

- **Supabase pausa los proyectos gratuitos tras unos 7 días con poca actividad** y avisa por correo antes. Con la familia usándola basta, pero si pasa semanas sin uso habrá que entrar al panel y presionar **Resume project**; los datos se conservan. ([docs](https://supabase.com/docs/guides/platform/free-project-pausing))
- Los inicios de sesión anónimos están limitados a 30 por hora por IP de forma predeterminada. Para una familia sobra. ([docs](https://supabase.com/docs/guides/auth/auth-anonymous))
- microlink.io gratis permite unas 50 consultas al día. Si falla, el regalo se guarda igual, solo que sin foto.
- Cloudflare Pages gratis cubre esto de sobra. Revisa las cuotas vigentes antes de publicar.

## Pruebas realizadas

- **Build de producción** (`npm run build`): OK, sin secretos en el bundle.
- **Seguridad en Postgres 16** con la migración real y stubs de Supabase (`supabase/tests/`), 21 casos OK:
  - Sin sesión o sin código no se lee nada.
  - El cliente no puede llamar `join_family` directamente ni leer el esquema privado.
  - Un código incorrecto no da acceso; el correcto sí, sin importar mayúsculas ni espacios.
  - Sin "quién soy" no se puede escribir, y "quién soy" se elige una sola vez.
  - Mamá no agrega, edita, mueve ni borra regalos de Papá.
  - Se rechazan URLs que no sean http/https.
  - Un teléfono revocado pierde acceso.
  - El límite de intentos bloquea tras 5 fallos.

  Para repetirlo en un Postgres local:
  ```bash
  psql $DB -f supabase/tests/stubs.sql -f supabase/migrations/20261202000001_schema.sql
  sed 's/CAMBIA-ESTO-//' supabase/seed.example.sql | psql $DB
  psql $DB -f supabase/tests/rls_test.sql
  ```
- **Navegador (Chromium, 390 px y 1280 px)** con Supabase simulado, 23 casos OK: flujo de código y "quién soy", tarjetas, listas ajenas sin botones de edición, botón atrás, validación, foto y nombre desde el enlace, doble pulsación sin duplicar, editar, eliminar con confirmación, reapertura sin pedir código, aviso sin conexión, sin desbordes y sin errores de JavaScript.

**Pendiente de probar con el proyecto real:** la Edge Function desplegada, Realtime entre dos teléfonos, las fotos del bucket privado y la instalación en un iPhone y un Android reales.

## Estructura

```
src/
  App.vue                     estados: cargando / sin conexión / acceso / listas
  components/
    FamilyAccess.vue          código familiar y "¿quién eres?"
    FamilyWishlist.vue        tarjetas de la familia y lista de cada uno
    GiftCard.vue              un regalo (editar / eliminar con confirmación)
    GiftForm.vue              agregar / editar, con foto desde el enlace
    MemberAvatar.vue          foto o inicial
  composables/useAuth.js      sesión anónima, código, vínculo con integrante
  composables/useWishlist.js  datos, Realtime y CRUD
  lib/supabase.js, lib/linkPreview.js
  config/family.js            nombre de la app, colores y opciones (sin secretos)
supabase/
  migrations/                 tablas, RLS, funciones, storage, realtime
  functions/join-family/      validación del código
  seed.example.sql            sembrado y comandos de administración
  tests/                      prueba de seguridad
scripts/make-icons.mjs        genera los íconos desde public/favicon.svg
```
