# EnComún

Cuentas claras entre herederos que comparten un bien: quién pagó, quién cobró y cuánto se deben.

**Estado:** base técnica (etapa 1). La API, la web y la base de datos arrancan; todavía no hay
funciones para los herederos ni usuarios.

## Arrancar

Con Docker:

```bash
docker compose up -d --build
```

Web en http://localhost:8080 y documentación de la API en http://localhost:8080/api/docs.

Para desarrollar (Node 22.12 o superior):

```bash
docker compose up -d db
cd api && npm ci && cp .env.example .env && npm run db:deploy && npm run build && npm run start:dev
cd web && npm ci && npm run dev
```

Pruebas: `npm test` en `api/` y `web/`; `npm run test:e2e` en `api/` (necesita Docker).

## Stack

NestJS 12, Prisma 7, PostgreSQL 17, React 19, TanStack Query, Vite, Vitest, Testcontainers, GitHub Actions.

## Documentación

- [El problema](docs/caso-de-negocio.md)
- [Reglas del negocio](docs/reglas.md)
- [Diseño técnico](docs/diseno.md)
- [Guía maestra](docs/guia-maestra.md)
- Bocetos navegables: `docs/bocetos/libro.html` y `docs/bocetos/plano.html`
