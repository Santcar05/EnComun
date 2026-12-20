import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { type Bien, pedir, type Transferencia } from '../api/cliente.ts';
import { formatear } from '../libro/dinero.ts';
import { useRefrescarLibro } from '../libro/useRefrescarLibro.ts';

/** Los pagos que dejarían a todos a paz. Registrar uno es anotar un PAGO en el libro, no mover dinero. */
export function Paz({ casa }: { casa: Bien }) {
  const lista = useQuery({
    queryKey: ['transferencias', casa.id],
    queryFn: () => pedir<Transferencia[]>(`/bienes/${casa.id}/transferencias`),
  });
  const nombre = (id: string) => casa.participantes.find((p) => p.id === id)?.nombre ?? 'Alguien';

  if (lista.isPending) return <p role="status">Calculando…</p>;
  if (lista.isError) return <p role="alert" className="error">No pudimos calcular los pagos. {lista.error.message}</p>;
  if (lista.data.length === 0) return <p className="nota">Todos están a paz: no hay pagos pendientes.</p>;

  return (
    <ul className="paz">
      {lista.data.map((t) => (
        <Fila key={`${t.de}-${t.a}-${t.pesos}`} t={t} casa={casa} nombre={nombre} />
      ))}
    </ul>
  );
}

function Fila({ t, casa, nombre }: { t: Transferencia; casa: Bien; nombre: (id: string) => string }) {
  const refrescar = useRefrescarLibro(casa.id);
  // Misma clave en cada reintento de esta fila: un doble clic no registra el pago dos veces.
  const [clave] = useState(() => crypto.randomUUID());
  const yo = casa.participantes.find((p) => p.soyYo)!;
  const puedeRegistrar = yo.id === t.de || casa.miRol === 'ADMINISTRADOR';

  const registrar = useMutation({
    mutationFn: () =>
      pedir(`/bienes/${casa.id}/movimientos`, 'POST', {
        tipo: 'PAGO',
        concepto: `Pago de ${nombre(t.de)} a ${nombre(t.a)}`,
        pesos: t.pesos,
        fecha: new Date().toISOString().slice(0, 10),
        hechoPorId: t.de,
        paraId: t.a,
        claveIdempotencia: clave,
      }),
    onSuccess: refrescar,
  });

  return (
    <li>
      <div>
        <span>{nombre(t.de)} le paga a {nombre(t.a)}</span>
        {registrar.isError && <p role="alert" className="error">{registrar.error.message}</p>}
      </div>
      <span className="mono">{formatear(t.pesos)}</span>
      {puedeRegistrar && (
        <button type="button" className="secundario" disabled={registrar.isPending} onClick={() => registrar.mutate()}>
          {registrar.isPending ? 'Registrando…' : 'Registrar este pago'}
        </button>
      )}
    </li>
  );
}
