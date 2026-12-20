import { useMutation, useQuery } from '@tanstack/react-query';
import { type Bien, pedir, type Uso } from '../api/cliente.ts';
import { formatear } from '../libro/dinero.ts';
import { useRefrescarLibro } from '../libro/useRefrescarLibro.ts';

const fecha = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const dia = (iso: string) => fecha.format(new Date(`${iso}T00:00:00Z`)).replaceAll(' de ', ' ');

/** Quién ocupa el bien y cuántos meses de compensación faltan por cobrar. */
export function Usos({ casa }: { casa: Bien }) {
  const lista = useQuery({ queryKey: ['usos', casa.id], queryFn: () => pedir<Uso[]>(`/bienes/${casa.id}/usos`) });

  if (lista.isPending) return <p role="status">Cargando…</p>;
  if (lista.isError) return <p role="alert" className="error">No pudimos cargar los usos exclusivos. {lista.error.message}</p>;
  if (lista.data.length === 0) {
    return <p className="nota">Nadie ocupa el bien en exclusiva. Si alguien va a vivir en él, se propone arriba y, si se aprueba, se compensa al resto cada mes.</p>;
  }
  return (
    <ul className="usos">
      {lista.data.map((u) => (
        <Fila key={u.id} u={u} casa={casa} />
      ))}
    </ul>
  );
}

function Fila({ u, casa }: { u: Uso; casa: Bien }) {
  const refrescar = useRefrescarLibro(casa.id);
  const esAdmin = casa.miRol === 'ADMINISTRADOR';
  const liquidar = useMutation({ mutationFn: () => pedir<{ generados: number }>(`/bienes/${casa.id}/usos/${u.id}/liquidar`, 'POST'), onSuccess: refrescar });
  const terminar = useMutation({ mutationFn: () => pedir(`/bienes/${casa.id}/usos/${u.id}/terminar`, 'POST'), onSuccess: refrescar });

  return (
    <li className={`uso${u.hasta ? ' terminado' : ''}`}>
      <div>
        <b>{u.ocupante} ocupa la casa</b>
        <span className="quien">
          Desde el {dia(u.desde)}
          {u.hasta ? ` hasta el ${dia(u.hasta)}` : ''} · compensa {formatear(u.canon)} al mes
        </span>
        <span className="quien">
          {u.cobrosHechos} {u.cobrosHechos === 1 ? 'mes cobrado' : 'meses cobrados'}
          {u.cobrosPendientes > 0 ? ` · faltan ${u.cobrosPendientes} por cobrar` : ' · al día'}
        </span>
        {liquidar.isSuccess && <span role="status" className="estado ok">Se cobraron {liquidar.data.generados} {liquidar.data.generados === 1 ? 'mes' : 'meses'}.</span>}
        {(liquidar.isError || terminar.isError) && <span role="alert" className="error">{(liquidar.error ?? terminar.error)!.message}</span>}
      </div>
      {esAdmin && (
        <div className="acciones">
          <button type="button" disabled={liquidar.isPending || u.cobrosPendientes === 0} onClick={() => liquidar.mutate()}>
            {liquidar.isPending ? 'Cobrando…' : 'Cobrar los meses pendientes'}
          </button>
          {!u.hasta && (
            <button type="button" className="secundario" disabled={terminar.isPending} onClick={() => terminar.mutate()}>
              Terminar el uso
            </button>
          )}
        </div>
      )}
    </li>
  );
}
