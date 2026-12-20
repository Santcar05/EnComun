import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { type Bien, pedir, type Propuesta } from '../api/cliente.ts';
import { formatear, leerPesos } from '../libro/dinero.ts';
import { useRefrescarLibro } from '../libro/useRefrescarLibro.ts';

type Simulacion = {
  precio: number;
  gastosVenta: number;
  totalNeto: number;
  herederos: Array<{ participanteId: string; nombre: string; parte: number; saldo: number; neto: number; debeAlCerrar: boolean }>;
};
type VentaRegistrada = { id: string; propuestaId: string; recibeId: string; precio: number; gastosVenta: number; fecha: string };

/** Qué recibiría cada heredero si se vendiera, y el registro de la venta cuando los herederos la aprobaron. */
export function Venta({ casa }: { casa: Bien }) {
  const refrescar = useRefrescarLibro(casa.id);
  const esAdmin = casa.miRol === 'ADMINISTRADOR';
  const [precio, setPrecio] = useState('');
  const [gastos, setGastos] = useState('');
  const [recibe, setRecibe] = useState(casa.participantes.find((p) => p.soyYo)?.id ?? '');
  const [hoy] = useState(() => new Date().toISOString().slice(0, 10));

  const venta = useQuery({ queryKey: ['venta', casa.id], queryFn: () => pedir<{ venta: VentaRegistrada | null }>(`/bienes/${casa.id}/ventas`) });
  const propuestas = useQuery({ queryKey: ['propuestas', casa.id], queryFn: () => pedir<Propuesta[]>(`/bienes/${casa.id}/propuestas`) });
  const aprobada = propuestas.data?.find((p) => p.tipo === 'VENDER' && p.estado === 'APROBADA');

  const montos = { precio: leerPesos(precio), gastos: gastos.trim() === '' ? 0 : leerPesos(gastos) };
  const simular = useMutation({
    mutationFn: () => pedir<Simulacion>(`/bienes/${casa.id}/ventas/simulacion`, 'POST', { precio: montos.precio, gastosVenta: montos.gastos }),
  });
  const registrar = useMutation({
    mutationFn: () =>
      pedir(`/bienes/${casa.id}/ventas`, 'POST', {
        propuestaId: aprobada!.id,
        recibeId: recibe,
        precio: montos.precio,
        gastosVenta: montos.gastos,
        fecha: hoy,
      }),
    onSuccess: () => {
      refrescar();
      void venta.refetch();
    },
  });

  if (venta.data?.venta) {
    const v = venta.data.venta;
    const quien = casa.participantes.find((p) => p.id === v.recibeId)?.nombre ?? 'Alguien';
    return (
      <p className="vendida">
        La casa se vendió el {v.fecha} por {formatear(v.precio)}
        {v.gastosVenta > 0 ? `, con ${formatear(v.gastosVenta)} de gastos` : ''}. {quien} recibió el dinero: el panel «Para quedar a paz» muestra lo que
        le toca a cada quien.
      </p>
    );
  }

  const datosValidos = montos.precio !== null && montos.gastos !== null && montos.gastos <= montos.precio;
  const s = simular.data;

  return (
    <>
      <form
        className="anotar"
        onSubmit={(e) => {
          e.preventDefault();
          if (datosValidos) simular.mutate();
        }}
      >
        <div className="dos">
          <label>
            Precio de venta
            <input inputMode="numeric" value={precio} onChange={(e) => setPrecio(e.target.value)} placeholder="600.000.000" aria-invalid={precio !== '' && montos.precio === null} />
          </label>
          <label>
            Gastos de la venta
            <input inputMode="numeric" value={gastos} onChange={(e) => setGastos(e.target.value)} placeholder="18.000.000" aria-invalid={gastos !== '' && montos.gastos === null} />
          </label>
        </div>
        {simular.isError && <p role="alert" className="error">{simular.error.message}</p>}
        <button type="submit" className="secundario" disabled={!datosValidos || simular.isPending}>Simular</button>
      </form>

      {s && (
        <div className="liquidacion">
          <table>
            <thead>
              <tr>
                <th>Heredero</th>
                <th>Su parte</th>
                <th>Lo que le deben o debe</th>
                <th>Recibe o pone</th>
              </tr>
            </thead>
            <tbody>
              {s.herederos.map((h) => (
                <tr key={h.participanteId} className={h.debeAlCerrar ? 'pone' : undefined}>
                  <td>{h.nombre}</td>
                  <td className="mono">{formatear(h.parte)}</td>
                  <td className="mono">{h.saldo === 0 ? 'A paz' : `${h.saldo < 0 ? '−' : '+'}${formatear(h.saldo)}`}</td>
                  <td className="mono neto">{formatear(h.neto)}{h.debeAlCerrar ? ' (debe poner)' : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="nota">Entre todos se reparte en total {formatear(s.totalNeto)}: el precio menos los gastos. Es una simulación; no cambia nada.</p>
        </div>
      )}

      {esAdmin && !aprobada && (
        <p className="nota">Para registrar la venta se necesita una votación de venta aprobada. Ábrela en «Decisiones».</p>
      )}
      {esAdmin && aprobada && (
        <div className="registrar-venta">
          <label>
            ¿Quién recibe el dinero?
            <select value={recibe} onChange={(e) => setRecibe(e.target.value)}>
              {casa.participantes.filter((p) => p.rol !== 'ASESOR').map((p) => (
                <option key={p.id} value={p.id}>{p.nombre}</option>
              ))}
            </select>
          </label>
          {registrar.isError && <p role="alert" className="error">{registrar.error.message}</p>}
          <button type="button" disabled={!datosValidos || registrar.isPending} onClick={() => registrar.mutate()}>
            {registrar.isPending ? 'Registrando…' : 'Registrar la venta'}
          </button>
          <p className="nota">Esto anota en el libro el precio y los gastos. No vende nada por sí solo ni reemplaza la escritura.</p>
        </div>
      )}
    </>
  );
}
