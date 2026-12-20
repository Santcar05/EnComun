import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { type Bien, type Movimiento, pedir } from '../api/cliente.ts';
import { formatear } from './dinero.ts';

const fecha = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const verbo = { GASTO: 'pagó', RENTA: 'cobró', REVERSO: 'reverso de' } as const;
const kb = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

export function Libro({ casa }: { casa: Bien }) {
  const lista = useQuery({
    queryKey: ['movimientos', casa.id],
    queryFn: () => pedir<Movimiento[]>(`/bienes/${casa.id}/movimientos`),
  });
  const yo = casa.participantes.find((p) => p.soyYo)!;

  if (lista.isPending) return <p role="status">Cargando el libro…</p>;
  if (lista.isError) return <p role="alert" className="error">No pudimos cargar el libro. {lista.error.message}</p>;
  if (lista.data.length === 0) return <p className="nota">El libro está vacío. Cada gasto o renta que se anote aparecerá aquí y no se podrá borrar: solo reversar.</p>;

  return (
    <ol className="libro">
      {lista.data.map((m) => (
        <Fila key={m.id} m={m} casa={casa} puedeReversar={m.estado === 'vigente' && (casa.miRol === 'ADMINISTRADOR' || m.registradoPorId === yo.id)} />
      ))}
    </ol>
  );
}

function Fila({ m, casa, puedeReversar }: { m: Movimiento; casa: Bien; puedeReversar: boolean }) {
  const cliente = useQueryClient();
  const [abierto, setAbierto] = useState(false);
  const reversar = useMutation({
    mutationFn: (motivo: string) => pedir(`/bienes/${casa.id}/movimientos/${m.id}/reverso`, 'POST', { motivo }),
    onSuccess: () => {
      setAbierto(false);
      void cliente.invalidateQueries({ queryKey: ['movimientos', casa.id] });
      void cliente.invalidateQueries({ queryKey: ['saldos', casa.id] });
    },
  });

  return (
    <li className={`mov ${m.estado}`}>
      <time dateTime={m.fecha}>{fecha.format(new Date(`${m.fecha}T00:00:00Z`)).replaceAll(' de ', ' ')}</time>
      <div className="detalle">
        <b>{m.concepto}</b>
        <span className="quien">
          {m.estado === 'reverso' ? `Reversa un movimiento de ${m.hechoPor}` : `${m.hechoPor} ${verbo[m.tipo]}`}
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
