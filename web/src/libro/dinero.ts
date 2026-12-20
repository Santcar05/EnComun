const MAXIMO = 1_000_000_000_000;

const formato = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 });

/** "$2.400.000". Sin signo: quien lo muestra dice si es "debe" o "le deben". */
export const formatear = (pesos: number): string => `$${formato.format(Math.abs(pesos))}`;

/** Lee "2400000", "2.400.000" o "$ 2.400.000". Solo pesos enteros: nada de decimales. */
export function leerPesos(entrada: string): number | null {
  const limpio = entrada.replace(/[$\s]/g, '');
  const sinPuntos = /^\d{1,3}(\.\d{3})+$/.test(limpio) ? limpio.replaceAll('.', '') : limpio;
  if (!/^\d+$/.test(sinPuntos)) return null;
  const pesos = Number(sinPuntos);
  return pesos > 0 && pesos <= MAXIMO ? pesos : null;
}
