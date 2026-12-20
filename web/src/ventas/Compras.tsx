import { useMutation, useQuery } from '@tanstack/react-query';
import { type Bien, type Oferta, pedir } from '../api/cliente.ts';
import { formatear, leerPesos } from '../libro/dinero.ts';
import { useRefrescarLibro } from '../libro/useRefrescarLibro.ts';
import { leerFraccion, texto } from '../plano/fracciones.ts';

const ESTADO = { PROPUESTA: 'Esperando respuesta', ACEPTADA: 'Aceptada', RECHAZADA: 'Rechazada', CANCELADA: 'Cancelada' } as const;

/** Un heredero le compra a otro una fracción del bien: al aceptar cambian las partes y queda el pago en el libro. */
export function Compras({ casa }: { casa: Bien }) {
  const lista = useQuery({ queryKey: ['ofertas', casa.id], queryFn: () => pedir<Oferta[]>(`/bienes/${casa.id}/ofertas`) });

  return (
    <>
      {lista.isPending && <p role="status">Cargando…</p>}
      {lista.isError && <p role="alert" className="error">No pudimos cargar las ofertas. {lista.error.message}</p>}
      {lista.isSuccess && lista.data.length === 0 && (
        <p className="nota">Si un heredero quiere comprarle a otro una parte de la casa, lo propone aquí; el vendedor decide si acepta.</p>
      )}
      {lista.isSuccess && lista.data.length > 0 && (
        <ul className="ofertas">
          {lista.data.map((o) => (
            <Fila key={o.id} o={o} casa={casa} />
          ))}
        </ul>
      )}
      {casa.miRol !== 'ASESOR' && (
        <details className="proponer">
          <summary>Proponer la compra de una parte</summary>
          <Nueva casa={casa} />
        </details>
      )}
    </>
  );
}

function Fila({ o, casa }: { o: Oferta; casa: Bien }) {
  const refrescar = useRefrescarLibro(casa.id);
  const nombre = (id: string) => casa.participantes.find((p) => p.id === id)?.nombre ?? 'Alguien';
  const yo = casa.participantes.find((p) => p.soyYo)!;
  const resolver = useMutation({
    mutationFn: (accion: 'aceptar' | 'rechazar' | 'cancelar') => pedir(`/bienes/${casa.id}/ofertas/${o.id}/${accion}`, 'POST'),
    onSuccess: refrescar,
  });

  return (
    <li className={`oferta ${o.estado.toLowerCase()}`}>
      <div>
        <b>{nombre(o.compradorId)} le compra {texto(o.fraccion)} de la casa a {nombre(o.vendedorId)}</b>
        <span className="quien">por {formatear(o.precio)} · {ESTADO[o.estado]}</span>
        {resolver.isError && <span role="alert" className="error">{resolver.error.message}</span>}
      </div>
      {o.estado === 'PROPUESTA' && (
        <div className="acciones">
          {yo.id === o.vendedorId && (
            <>
              <button type="button" disabled={resolver.isPending} onClick={() => resolver.mutate('aceptar')}>Aceptar</button>
              <button type="button" className="secundario" disabled={resolver.isPending} onClick={() => resolver.mutate('rechazar')}>Rechazar</button>
            </>
          )}
          {(o.creadaPorId === yo.id || casa.miRol === 'ADMINISTRADOR') && (
            <button type="button" className="secundario" disabled={resolver.isPending} onClick={() => resolver.mutate('cancelar')}>Cancelar</button>
          )}
        </div>
      )}
    </li>
  );
}

function Nueva({ casa }: { casa: Bien }) {
  const refrescar = useRefrescarLibro(casa.id);
  const yo = casa.participantes.find((p) => p.soyYo)!;
  const herederos = casa.participantes.filter((p) => p.rol !== 'ASESOR');
  const crear = useMutation({ mutationFn: (cuerpo: unknown) => pedir(`/bienes/${casa.id}/ofertas`, 'POST', cuerpo), onSuccess: refrescar });

  return (
    <form
      className="anotar"
      onSubmit={(e) => {
        e.preventDefault();
        const formulario = e.currentTarget;
        const f = new FormData(formulario);
        const fraccion = leerFraccion(String(f.get('fraccion')));
        const precio = leerPesos(String(f.get('precio')));
        if (!fraccion || !precio) return;
        crear.mutate(
          { vendedorId: String(f.get('vendedor')), compradorId: String(f.get('comprador')), fraccion, precio },
          { onSuccess: () => formulario.reset() },
        );
      }}
    >
      <div className="dos">
        <label>
          Quién vende
          <select name="vendedor">
            {herederos.filter((p) => p.parte).map((p) => (
              <option key={p.id} value={p.id}>{p.nombre} ({p.parte ? texto(p.parte) : ''})</option>
            ))}
          </select>
        </label>
        <label>
          Quién compra
          <select name="comprador" defaultValue={yo.rol === 'ASESOR' ? undefined : yo.id}>
            {herederos.map((p) => (
              <option key={p.id} value={p.id}>{p.nombre}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="dos">
        <label>
          Qué parte de la casa (como 1/8)
          <input name="fraccion" required placeholder="1/8" />
        </label>
        <label>
          Precio
          <input name="precio" inputMode="numeric" required placeholder="75.000.000" />
        </label>
      </div>
      {crear.isError && <p role="alert" className="error">{crear.error.message}</p>}
      <button type="submit" disabled={crear.isPending}>{crear.isPending ? 'Proponiendo…' : 'Proponer la compra'}</button>
    </form>
  );
}
