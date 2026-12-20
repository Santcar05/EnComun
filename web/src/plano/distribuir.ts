export type Parte = { id: string; peso: number };
export type Cuarto = { id: string; x: number; y: number; ancho: number; alto: number };

/**
 * Reparte la casa (un cuadrado de lado 1) en cuartos de área proporcional al peso.
 * Divide el grupo en dos mitades de peso parecido y corta por el lado más largo,
 * de modo que sirve para cualquier número de herederos sin dejar cuartos en forma de ranura.
 */
export function distribuir(partes: Parte[]): Cuarto[] {
  const total = partes.reduce((s, p) => s + p.peso, 0);
  if (partes.length === 0 || total <= 0) return [];
  const cuartos = cortar(partes, { x: 0, y: 0, ancho: 1, alto: 1 });
  // Se devuelven en el orden recibido: el plano no se "baraja" cuando cambia un número.
  return partes.map((p) => cuartos.find((c) => c.id === p.id)!);
}

type Zona = { x: number; y: number; ancho: number; alto: number };

function cortar(partes: Parte[], zona: Zona): Cuarto[] {
  if (partes.length === 1) return [{ id: partes[0].id, ...zona }];
  const [a, b] = dividir(partes);
  const pesoA = suma(a);
  const fraccion = pesoA / (pesoA + suma(b));
  if (zona.ancho >= zona.alto) {
    const anchoA = zona.ancho * fraccion;
    return [
      ...cortar(a, { ...zona, ancho: anchoA }),
      ...cortar(b, { ...zona, x: zona.x + anchoA, ancho: zona.ancho - anchoA }),
    ];
  }
  const altoA = zona.alto * fraccion;
  return [
    ...cortar(a, { ...zona, alto: altoA }),
    ...cortar(b, { ...zona, y: zona.y + altoA, alto: zona.alto - altoA }),
  ];
}

const suma = (partes: Parte[]) => partes.reduce((s, p) => s + p.peso, 0);

/** Reparte de mayor a menor siempre en el grupo más liviano; el desempate es el orden recibido. */
function dividir(partes: Parte[]): [Parte[], Parte[]] {
  const grupos: [Parte[], Parte[]] = [[], []];
  const pesos = [0, 0];
  const orden = partes.map((p, i) => ({ p, i })).sort((x, y) => y.p.peso - x.p.peso || x.i - y.i);
  for (const { p } of orden) {
    const destino = pesos[0] <= pesos[1] ? 0 : 1;
    grupos[destino].push(p);
    pesos[destino] += p.peso;
  }
  return grupos;
}
