# EnComún

Cuentas claras entre herederos que comparten un bien: quién pagó, quién cobró y cuánto se deben.

**Estado:** etapa 6 de 8. Se puede crear una casa, invitar a los herederos, repartir las partes, anotar gastos y
rentas con soportes, reversarlos, ver quién debe y a quién le deben, registrar los pagos que dejan todo a paz, disputar un movimiento pactar pagos en cuotas, votar decisiones ponderadas por participación compensar el uso exclusivo del bien, simular y registrar su venta, comprarle la parte a otro heredero y descargar el estado de cuentas en PDF. Todavía no hay usuarios reales.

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
