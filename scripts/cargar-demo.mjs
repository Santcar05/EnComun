// Crea una casa de muestra con cuatro herederos inventados, a través de la API pública.
// Uso: node scripts/cargar-demo.mjs http://localhost:8080
// Si las cuentas de muestra ya existen, entra con ellas. Crea una casa nueva en cada ejecución.
// Las claves de las cuentas de muestra son públicas (están en este archivo): no uses esto con datos reales.

const base = process.argv[2]?.replace(/\/$/, '');
if (!base || !/^https?:\/\//.test(base)) {
  console.error('Uso: node scripts/cargar-demo.mjs <url de la web o de la API, p. ej. http://localhost:8080>');
  process.exit(1);
}

const CLAVE = 'clave-de-muestra-2026';
const hoy = new Date();
const dia = (desplazamiento = 0) => new Date(hoy.getTime() + desplazamiento * 86_400_000).toISOString().slice(0, 10);

class Sesion {
  cookie = '';
  async pedir(ruta, cuerpo, metodo = cuerpo === undefined ? 'GET' : 'POST') {
    const r = await fetch(`${base}/api${ruta}`, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', ...(this.cookie && { Cookie: this.cookie }) },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
    const nueva = r.headers.getSetCookie?.().find((c) => c.startsWith('sesion='));
    if (nueva) this.cookie = nueva.split(';')[0];
    const texto = await r.text();
    const datos = texto ? JSON.parse(texto) : undefined;
    if (!r.ok) throw Object.assign(new Error(`${metodo} ${ruta} → ${r.status} ${JSON.stringify(datos)}`), { estado: r.status });
    return datos;
  }
}

async function persona(nombre, correo) {
  const s = new Sesion();
  try {
    await s.pedir('/auth/registro', { correo, nombre, clave: CLAVE });
  } catch (e) {
    if (e.estado !== 409) throw e;
    await s.pedir('/auth/entrar', { correo, clave: CLAVE });
  }
  return s;
}

const sesiones = {
  Marta: await persona('Marta', 'marta.muestra@ejemplo.com'),
  Julián: await persona('Julián', 'julian.muestra@ejemplo.com'),
  Ana: await persona('Ana', 'ana.muestra@ejemplo.com'),
  Diego: await persona('Diego', 'diego.muestra@ejemplo.com'),
};

const casa = await sesiones.Marta.pedir('/bienes', { nombre: 'Casa de muestra', ciudad: 'Bogotá' });
const url = `/bienes/${casa.id}`;
const ids = { Marta: casa.participantes[0].id };
for (const nombre of ['Julián', 'Ana', 'Diego']) {
  const { id } = await sesiones.Marta.pedir(`${url}/participantes`, { nombre, rol: 'HEREDERO' });
  ids[nombre] = id;
  const { codigo } = await sesiones.Marta.pedir(`${url}/participantes/${id}/invitacion`, {});
  await sesiones[nombre].pedir('/invitaciones/aceptar', { codigo });
}

const partes = { Marta: [1, 3], Julián: [1, 3], Ana: [1, 6], Diego: [1, 6] };
await sesiones.Marta.pedir(
  `${url}/participaciones`,
  { partes: Object.entries(partes).map(([n, [numerador, denominador]]) => ({ participanteId: ids[n], numerador, denominador })) },
  'PUT',
);

const anotar = (quien, datos) => sesiones.Marta.pedir(`${url}/movimientos`, { fecha: dia(), claveIdempotencia: crypto.randomUUID(), ...datos, hechoPorId: ids[quien] });
await anotar('Julián', { tipo: 'GASTO', concepto: 'Impuesto predial 2026', pesos: 2_400_000, fecha: dia(-90) });
await anotar('Marta', { tipo: 'RENTA', concepto: 'Arriendo de octubre', pesos: 1_800_000, fecha: dia(-60) });
const cubierta = await anotar('Ana', { tipo: 'GASTO', concepto: 'Arreglo de la cubierta', pesos: 900_000, fecha: dia(-30) });
await sesiones.Diego.pedir(`${url}/movimientos`, {
  tipo: 'PAGO', concepto: 'Pago de Diego a Ana', pesos: 250_000, fecha: dia(-5), hechoPorId: ids.Diego, paraId: ids.Ana, claveIdempotencia: crypto.randomUUID(),
});
await sesiones.Julián.pedir(`${url}/movimientos/${cubierta.id}/disputas`, { motivo: 'Creo que la cotización era de $750.000' });

const propuesta = await sesiones.Marta.pedir(`${url}/propuestas`, {
  tipo: 'REPARAR', titulo: 'Cambiar la tubería del baño', descripcion: 'Hay una filtración desde hace semanas.', mayoria: 'SIMPLE', cierra: dia(14),
});
await sesiones.Marta.pedir(`${url}/propuestas/${propuesta.id}/voto`, { voto: 'SI' });
await sesiones.Ana.pedir(`${url}/propuestas/${propuesta.id}/voto`, { voto: 'SI' });

console.log(`Casa de muestra creada: ${base}/casa/${casa.id}`);
console.log(`Entra con marta.muestra@ejemplo.com (administra) y la clave ${CLAVE}.`);
console.log('Las otras cuentas de muestra: julian, ana y diego, con el mismo formato de correo y la misma clave.');
