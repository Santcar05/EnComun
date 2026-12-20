export type Salud = { estado: 'ok'; base: 'ok' };

export async function consultarSalud(): Promise<Salud> {
  const respuesta = await fetch('/api/health');
  if (!respuesta.ok) throw new Error(`El servidor respondió ${respuesta.status}`);
  return (await respuesta.json()) as Salud;
}
