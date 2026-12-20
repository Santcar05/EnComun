import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Cada archivo levanta su propia base y varios corren a la vez: la primera prueba de cada uno puede tardar más de 5 s.
    testTimeout: 30_000,
  },
});
