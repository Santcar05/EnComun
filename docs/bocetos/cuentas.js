// Datos de muestra y cálculo compartido por los dos bocetos. No es el código del producto.
const Cuentas = (() => {
  const personas = [
    { id: "marta", nombre: "Marta", n: 1, d: 3 },
    { id: "julian", nombre: "Julián", n: 1, d: 3 },
    { id: "ana", nombre: "Ana", n: 1, d: 6 },
    { id: "diego", nombre: "Diego", n: 1, d: 6 },
  ];
  const movimientos = [
    { fecha: "2026-09-04", tipo: "gasto", concepto: "Impuesto predial 2026", pesos: 2400000, por: "julian" },
    { fecha: "2026-10-02", tipo: "renta", concepto: "Arriendo de octubre", pesos: 1800000, por: "marta" },
    { fecha: "2026-11-18", tipo: "gasto", concepto: "Arreglo de la cubierta", pesos: 900000, por: "ana" },
  ];

  // Parte entera para cada uno; los pesos sobrantes van a los mayores restos.
  function repartir(pesos, gente) {
    const partes = gente.map((p, orden) => ({
      id: p.id, orden, v: Math.floor((pesos * p.n) / p.d), resto: ((pesos * p.n) % p.d) / p.d,
    }));
    let sobra = pesos - partes.reduce((s, x) => s + x.v, 0);
    [...partes].sort((a, b) => b.resto - a.resto || a.orden - b.orden)
      .forEach((x) => { if (sobra > 0) { x.v += 1; sobra -= 1; } });
    return Object.fromEntries(partes.map((x) => [x.id, x.v]));
  }

  function saldos(lista = movimientos) {
    const s = Object.fromEntries(personas.map((p) => [p.id, 0]));
    for (const m of lista) {
      const signo = m.tipo === "gasto" ? 1 : -1;
      const partes = repartir(m.pesos, personas);
      s[m.por] += signo * m.pesos;
      for (const id in partes) s[id] -= signo * partes[id];
    }
    return s;
  }

  function transferencias(s) {
    const lista = Object.entries(s).map(([id, v]) => ({ id, v }));
    const out = [];
    for (;;) {
      lista.sort((a, b) => a.v - b.v);
      const debe = lista[0], recibe = lista[lista.length - 1];
      const valor = Math.min(-debe.v, recibe.v);
      if (valor <= 0) return out;
      out.push({ de: debe.id, a: recibe.id, valor });
      debe.v += valor;
      recibe.v -= valor;
    }
  }

  const plata = (v) => "$" + Math.abs(v).toLocaleString("es-CO");
  const nombre = (id) => personas.find((p) => p.id === id).nombre;
  return { personas, movimientos, repartir, saldos, transferencias, plata, nombre };
})();
if (typeof module !== "undefined") module.exports = Cuentas;
