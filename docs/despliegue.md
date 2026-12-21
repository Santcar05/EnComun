# Despliegue

Tres piezas, todas con plan gratuito (verifica sus condiciones al momento de desplegar; cambian):

| Pieza | Servicio | Por qué |
|---|---|---|
| Base de datos | Neon (PostgreSQL) | PostgreSQL gestionado; la API usa PostgreSQL 17 |
| API | Render (Docker) | Ejecuta la imagen de `api/Dockerfile` y aplica las migraciones al arrancar |
| Web | Vercel | Sirve la web y reenvía `/api` a la API, para que todo quede bajo un mismo origen |

## Pasos
1. **Base:** crea un proyecto en Neon y copia la cadena de conexión (`postgresql://…?sslmode=require`).
2. **API:** en Render, *New → Blueprint* sobre el repositorio (usa `render.yaml`). Pega la cadena de Neon en `DATABASE_URL`.
   `JWT_SECRET` lo genera Render. Comprueba `https://<tu-api>.onrender.com/api/health`.
3. **Web:** copia `web/vercel.json.ejemplo` a `web/vercel.json` y cambia `TU-API.onrender.com` por la dirección real. En Vercel importa el
   repositorio con *Root Directory* `web`.
4. **Datos de muestra (opcional):** `node scripts/cargar-demo.mjs https://<tu-web>.vercel.app` crea una casa de muestra con cuentas inventadas.
   Úsalo solo en un despliegue de demostración: sus claves se imprimen y son conocidas.

## Qué revisar tras desplegar
- `/api/health` responde 200 y `/api/docs` carga.
- Crear cuenta, crear una casa y anotar un gasto funciona (la cookie de sesión se envía por HTTPS: `COOKIE_SEGURA=true`).
- Las cabeceras de seguridad llegan (`curl -I https://<tu-web>`).

## Límites conocidos de este montaje
- **Plan gratuito de Render:** la API se duerme sin tráfico y la primera petición tarda varios segundos.
- **Soportes en la base:** los archivos adjuntos viven en PostgreSQL (hasta 5 MB cada uno). Con uso real convendría un almacenamiento de objetos.
- **Límite de intentos en memoria:** vale para una sola instancia; con varias haría falta un almacén compartido (Redis).
- **Imagen de la API (≈800 MB):** incluye la CLI de Prisma porque aplica las migraciones al arrancar. Separar las migraciones en otro paso la reduciría a la mitad.
- **Límite de intentos detrás de proxies:** con Vercel delante de Render, la API ve la dirección del proxy y no la de cada persona, así que el límite de intentos de acceso (10 por minuto) se comparte entre todas. Para uso real hay que configurar la confianza en proxies.
- **Sin correo:** no hay verificación de correo ni recuperación de clave; las invitaciones se comparten copiando un enlace.
