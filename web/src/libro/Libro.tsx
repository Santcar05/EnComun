import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { type Bien, type Disputa, type Movimiento, pedir } from '../api/cliente.ts';
import { formatear } from './dinero.ts';
import { useRefrescarLibro } from './useRefrescarLibro.ts';

const fecha = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const kb = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

function quien(m: Movimiento): string {
  if (m.estado === 'reverso') return `Reversa ${m.tipo === 'PAGO' ? 'un pago' : 'un movimiento'} de ${m.hechoPor}`;
  if (m.tipo === 'PAGO') return `${m.hechoPor} le pagó a ${m.para}`;
  return `${m.hechoPor} ${m.tipo === 'GASTO' ? 'pagó' : 'cobró'}`;
}

export function Libro({ casa }: { casa: Bien }) {
  const lista = useQuery({
    queryKey: ['movimientos', casa.id],
    queryFn: () => pedir<Movimiento[]>(`/bienes/${casa.id}/movimientos`),
  });
  const yo = casa.participantes.find((p) => p.soyYo)!;

  if (lista.isPending) return <p role="status">Cargando el libro…</p>;
  if (lista.isError) return <p role="alert" className="error">No pudimos cargar el libro. {lista.error.message}</p>;
  if (lista.data.length === 0) {
    return <p className="nota">El libro está vacío. Cada gasto, renta o pago que se anote aparecerá aquí y no se podrá borrar: solo reversar.</p>;
  }

  return (
    <ol className="libro">
      {lista.data.map((m) => (
        <Fila key={m.id} m={m} casa={casa} yoId={yo.id} />
      ))}
    </ol>
  );
}

function Fila({ m, casa, yoId }: { m: Movimiento; casa: Bien; yoId: string }) {
  const refrescar = useRefrescarLibro(casa.id);
  const [abierto, setAbierto] = useState(false);
  const esAdmin = casa.miRol === 'ADMINISTRADOR';
  const puedeReversar = m.estado === 'vigente' && (esAdmin || m.registradoPorId === yoId);
  const reversar = useMutation({
    mutationFn: (motivo: string) => pedir(`/bienes/${casa.id}/movimientos/${m.id}/reverso`, 'POST', { motivo }),
    onSuccess: () => {
      setAbierto(false);
      refrescar();
    },
  });

  return (
    <li className={`mov ${m.estado}${m.disputas.some((d) => d.estado === 'ABIERTA') ? ' en-disputa' : ''}`}>
      <time dateTime={m.fecha}>{fecha.format(new Date(`${m.fecha}T00:00:00Z`)).replaceAll(' de ', ' ')}</time>
      <div className="detalle">
        <b>{m.concepto}</b>
        <span className="quien">
          {quien(m)}
          {m.estado === 'reversado' && ' · reversado'}
        </span>
        {m.soportes.length > 0 && (
          <span className="soportes">
            {m.soportes.map((s) => (
              <a key={s.id} href={`/api/bienes/${casa.id}/soportes/${s.id}`} download>
                {s.nombre} <small>({kb(s.tamano)})</small>
              </a>
            ))}
          </span>
        )}
        <Disputas m={m} casa={casa} yoId={yoId} />
        {puedeReversar && !abierto && (
          <button type="button" className="secundario enlace-boton" onClick={() => setAbierto(true)}>
            Reversar
          </button>
        )}
        {abierto && (
          <form
            className="reverso"
            onSubmit={(e) => {
              e.preventDefault();
              reversar.mutate(String(new FormData(e.currentTarget).get('motivo')));
            }}
          >
            <label>
              ¿Por qué se reversa?
              <input name="motivo" required maxLength={200} autoFocus />
            </label>
            <div>
              <button type="submit" disabled={reversar.isPending}>Confirmar reverso</button>
              <button type="button" className="secundario" onClick={() => setAbierto(false)}>Cancelar</button>
            </div>
            {reversar.isError && <p role="alert" className="error">{reversar.error.message}</p>}
          </form>
        )}
      </div>
      <span className="monto mono">{formatear(m.pesos)}</span>
    </li>
  );
}

/** Desacuerdos sobre un movimiento: no lo cambian, pero quedan asentados y a la vista de todos. */
function Disputas({ m, casa, yoId }: { m: Movimiento; casa: Bien; yoId: string }) {
  const refrescar = useRefrescarLibro(casa.id);
  const [escribiendo, setEscribiendo] = useState<'abrir' | string | null>(null);
  const esAdmin = casa.miRol === 'ADMINISTRADOR';
  const yaDisputo = m.disputas.some((d) => d.estado === 'ABIERTA' && d.abiertaPorId === yoId);
  const puedeDisputar = casa.miRol !== 'ASESOR' && m.tipo !== 'REVERSO' && !yaDisputo;

  const accion = useMutation({
    mutationFn: ({ ruta, cuerpo }: { ruta: string; cuerpo?: unknown }) => pedir(`/bienes/${casa.id}${ruta}`, 'POST', cuerpo),
    onSuccess: () => {
      setEscribiendo(null);
      refrescar();
    },
  });

  return (
    <>
      {m.disputas.map((d) => (
        <div key={d.id} className={`disputa ${d.estado.toLowerCase()}`}>
          <DisputaTexto d={d} />
          {d.estado === 'ABIERTA' && esAdmin && escribiendo !== d.id && (
            <button type="button" className="secundario enlace-boton" onClick={() => setEscribiendo(d.id)}>Resolver</button>
          )}
          {d.estado === 'ABIERTA' && d.abiertaPorId === yoId && (
            <button type="button" className="secundario enlace-boton" onClick={() => accion.mutate({ ruta: `/disputas/${d.id}/retirar` })}>
              Retirar
            </button>
          )}
          {escribiendo === d.id && (
            <Escribir
              etiqueta="¿Cómo se resolvió?"
              boton="Marcar como resuelta"
              pendiente={accion.isPending}
              onCancelar={() => setEscribiendo(null)}
              onEnviar={(texto) => accion.mutate({ ruta: `/disputas/${d.id}/resolver`, cuerpo: { resolucion: texto } })}
            />
          )}
        </div>
      ))}
      {puedeDisputar && escribiendo !== 'abrir' && (
        <button type="button" className="secundario enlace-boton" onClick={() => setEscribiendo('abrir')}>Disputar</button>
      )}
      {escribiendo === 'abrir' && (
        <Escribir
          etiqueta="¿Qué no cuadra?"
          boton="Abrir disputa"
          pendiente={accion.isPending}
          onCancelar={() => setEscribiendo(null)}
          onEnviar={(texto) => accion.mutate({ ruta: `/movimientos/${m.id}/disputas`, cuerpo: { motivo: texto } })}
        />
      )}
      {accion.isError && <p role="alert" className="error">{accion.error.message}</p>}
    </>
  );
}

function DisputaTexto({ d }: { d: Disputa }) {
  if (d.estado === 'ABIERTA') return <span><b>En disputa</b> · {d.abiertaPor}: {d.motivo}</span>;
  if (d.estado === 'RESUELTA') return <span>Disputa resuelta · {d.resolucion}</span>;
  return <span>Disputa retirada por {d.abiertaPor}</span>;
}

function Escribir(props: { etiqueta: string; boton: string; pendiente: boolean; onEnviar: (t: string) => void; onCancelar: () => void }) {
  return (
    <form
      className="reverso"
      onSubmit={(e) => {
        e.preventDefault();
        props.onEnviar(String(new FormData(e.currentTarget).get('texto')));
      }}
    >
      <label>
        {props.etiqueta}
        <input name="texto" required maxLength={300} autoFocus />
      </label>
      <div>
        <button type="submit" disabled={props.pendiente}>{props.boton}</button>
        <button type="button" className="secundario" onClick={props.onCancelar}>Cancelar</button>
      </div>
    </form>
  );
}
