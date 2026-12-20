import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derivar = promisify(scrypt) as (
  clave: string,
  sal: Buffer,
  largo: number,
) => Promise<Buffer>;

export async function cifrarClave(clave: string): Promise<string> {
  const sal = randomBytes(16);
  const hash = await derivar(clave, sal, 64);
  return `${sal.toString('hex')}:${hash.toString('hex')}`;
}

export async function claveCorrecta(
  clave: string,
  guardado: string,
): Promise<boolean> {
  const [sal, hash] = guardado.split(':');
  const esperado = Buffer.from(hash, 'hex');
  const obtenido = await derivar(
    clave,
    Buffer.from(sal, 'hex'),
    esperado.length,
  );
  return timingSafeEqual(esperado, obtenido);
}
