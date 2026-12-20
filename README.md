# EnComún

Cuentas claras entre herederos que comparten un bien: quién pagó, quién cobró y cuánto se deben.

**Estado:** funcional de punta a punta (las 8 etapas, de la 0 a la 7). Todavía sin usuarios reales ni despliegue público: lo que
dice este repositorio es lo que se probó en local.

Una casa heredada, vista desde arriba: cada cuarto ocupa lo que vale la parte de cada heredero, y se llena según lo que debe o le deben.

![El plano de la casa con los saldos de cada heredero](docs/capturas/01-plano-y-saldos.png)

Se puede crear una casa, invitar a los herederos, repartir las partes (fracciones exactas), anotar gastos y rentas con soportes y reversos,
ver quién debe y a quién le deben, registrar los pagos que dejan todo a paz, disputar un movimiento, pactar pagos en cuotas, votar decisiones
ponderadas por participación, compensar el uso exclusivo del bien, comprarle la parte a otro heredero, simular y registrar la venta y descargar
el estado de cuentas en PDF.

| El libro, con una disputa abierta | Una votación con su meta | En el celular |
|---|---|---|
| ![El libro de movimientos](docs/capturas/02-libro-y-disputa.png) | ![Una votación ponderada](docs/capturas/03-votacion.png) | ![La casa en el celular](docs/capturas/04-celular.png) |

**Probar con datos de muestra:** `node scripts/cargar-demo.mjs http://localhost:8080` crea una casa con cuatro herederos inventados.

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
- [Despliegue](docs/despliegue.md)
