import { z } from 'zod';

const esquema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  JWT_SECRET: z.string().min(32),
  COOKIE_SEGURA: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  LIMITE_ACCESO: z.coerce.number().int().positive().default(10),
});

export type Env = z.infer<typeof esquema>;

/** Valida las variables de entorno al arrancar: mejor fallar aquí que en la primera petición. */
export function loadEnv(
  origen: Record<string, string | undefined> = process.env,
): Env {
  const resultado = esquema.safeParse(origen);
  if (!resultado.success) {
    const detalle = resultado.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`Configuración inválida. ${detalle}`);
  }
  return resultado.data;
}
