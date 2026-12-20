import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Vacía es válida para `prisma generate`, que no se conecta a la base.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
