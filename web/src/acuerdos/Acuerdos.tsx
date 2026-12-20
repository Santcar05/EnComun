import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { type Acuerdo, type Bien, type CuotaVista, pedir } from '../api/cliente.ts';
import { formatear } from '../libro/dinero.ts';
import { useRefrescarLibro } from '../libro/useRefrescarLibro.ts';
import { NuevoAcuerdo } from './NuevoAcuerdo.tsx';

const fecha = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const SITUACION: Record<Acuerdo['situacion'], string> = {
  PROPUESTO: 'Esperando que el acreedor acepte',
  AL_DIA: 'Al día',
  INCUMPLIDO: 'Incumplido: hay cuotas vencidas',
  CUMPLIDO: 'Cumplido',
  CANCELADO: 'Cancelado',
};

export function Acuerdos({ casa }: { casa: Bien }) {
  const lista = useQuery({ queryKey: ['acuerdos', casa.id], queryFn: () => pedir<Acuerdo[]>(`/bienes/${casa.id}/acuerdos`) });

  return (
    <>
      {lista.isPending && <p role="status">Cargando acuerdos…</p>}
      {lista.isError && <p role="alert" className="error">No pudimos cargar los acuerdos. {lista.error.message}</p>}
      {lista.isSuccess && lista.data.length === 0 && (
        <p className="nota">Si alguien no puede saldar de una vez, puede proponer pagar en cuotas. Quien recibe debe aceptar.</p>
      )}
      {lista.isSuccess && lista.data.length > 0 && (
        <ul className="acuerdos">
          {lista.data.map((a) => (
            <Tarjeta key={a.id} a={a} casa={casa} />
          ))}
        </ul>
      )}
      <details className="proponer">
        <summary>Proponer un acuerdo de pago</summary>
        <NuevoAcuerdo casa={casa} />
      </details>
    </>
  );
}

function Tarjeta({ a, casa }: { a: Acuerdo; casa: Bien }) {
  const refrescar = useRefrescarLibro(casa.id);
  const nombre = (id: string) => casa.participantes.find((p) => p.id === id)?.nombre ?? 'Alguien';
  const yo = casa.participantes.find((p) => p.soyYo)!;
  const esAdmin = casa.miRol === 'ADMINISTRADOR';

  const cambiar = useMutation({
    mutationFn: (accion: 'aceptar' | 'cancelar') => pedir(`/bienes/${casa.id}/acuerdos/${a.id}/${accion}`, 'POST'),
    onSuccess: refrescar,
  });

  return (
    <li className={`acuerdo ${a.situacion.toLowerCase()}`}>
      <header>
        <b>{nombre(a.deudorId)} le pagará a {nombre(a.acreedorId)}</b>
        <span className="mono">{formatear(a.pesos)}</span>
      </header>
      <p className="situacion">{SITUACION[a.situacion]}</p>
      <ol className="cuotas">
        {a.cuotas.map((c) => (
          <Cuota key={c.id} c={c} a={a} casa={casa} puedePagar={a.estado === 'VIGENTE' && (yo.id === a.deudorId || esAdmin)} />
        ))}
      </ol>
      <div className="acciones">
        {a.estado === 'PROPUESTO' && yo.id === a.acreedorId && (
          <button type="button" disabled={cambiar.isPending} onClick={() => cambiar.mutate('aceptar')}>Aceptar acuerdo</button>
        )}
        {a.estado !== 'CANCELADO' && (esAdmin || a.creadoPorId === yo.id) && (
          <button type="button" className="secundario" disabled={cambiar.isPending} onClick={() => cambiar.mutate('cancelar')}>
            Cancelar acuerdo
          </button>
        )}
      </div>
      {cambiar.isError && <p role="alert" className="error">{cambiar.error.message}</p>}
    </li>
  );
}

function Cuota({ c, a, casa, puedePagar }: { c: CuotaVista; a: Acuerdo; casa: Bien; puedePagar: boolean }) {
  const refrescar = useRefrescarLibro(casa.id);
  const [clave] = useState(() => crypto.randomUUID());
  const pagar = useMutation({
    mutationFn: () =>
      pedir(`/bienes/${casa.id}/movimientos`, 'POST', {
        tipo: 'PAGO',
        concepto: `Cuota ${c.numero} del acuerdo`,
        pesos: c.pesos,
        fecha: new Date().toISOString().slice(0, 10),
        hechoPorId: a.deudorId,
        paraId: a.acreedorId,
        cuotaId: c.id,
        claveIdempotencia: clave,
      }),
    onSuccess: refrescar,
  });

  return (
    <li className={`cuota ${c.estado.toLowerCase()}`}>
      <span>Cuota {c.numero} · vence {fecha.format(new Date(`${c.vence}T00:00:00Z`)).replaceAll(' de ', ' ')}</span>
      <span className="mono">{formatear(c.pesos)}</span>
      <span className="estado-cuota">{c.estado === 'PAGADA' ? 'Pagada' : c.estado === 'VENCIDA' ? 'Vencida' : 'Pendiente'}</span>
      {puedePagar && c.estado !== 'PAGADA' && (
        <button type="button" className="secundario" disabled={pagar.isPending} onClick={() => pagar.mutate()}>
          Registrar pago
        </button>
      )}
      {pagar.isError && <p role="alert" className="error">{pagar.error.message}</p>}
    </li>
  );
}
