import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { type Bien, pedir } from '../api/cliente.ts';
import { leerPesos } from '../libro/dinero.ts';
import { useRefrescarLibro } from '../libro/useRefrescarLibro.ts';

/** Quien debe propone cómo va a pagar; no vale hasta que quien recibe lo acepte. */
export function NuevoAcuerdo({ casa }: { casa: Bien }) {
  const refrescar = useRefrescarLibro(casa.id);
  const yo = casa.participantes.find((p) => p.soyYo)!;
  const esAdmin = casa.miRol === 'ADMINISTRADOR';
  const herederos = casa.participantes.filter((p) => p.rol !== 'ASESOR');
  const [deudor, setDeudor] = useState(yo.id);
  const [hoy] = useState(() => new Date().toISOString().slice(0, 10));

  const crear = useMutation({
    mutationFn: (d: { acreedorId: string; pesos: number; cuotas: number; primerVencimiento: string }) =>
      pedir(`/bienes/${casa.id}/acuerdos`, 'POST', { deudorId: deudor, ...d }),
    onSuccess: refrescar,
  });

  if (casa.miRol === 'ASESOR') return null;

  return (
    <form
      className="anotar"
      onSubmit={(e) => {
        e.preventDefault();
        const formulario = e.currentTarget;
        const f = new FormData(formulario);
        const pesos = leerPesos(String(f.get('pesos')));
        if (!pesos) return;
        crear.mutate(
          { acreedorId: String(f.get('acreedor')), pesos, cuotas: Number(f.get('cuotas')), primerVencimiento: String(f.get('vence')) },
          { onSuccess: () => formulario.reset() },
        );
      }}
    >
      <div className="dos">
        {esAdmin ? (
          <label>
            Quién debe
            <select value={deudor} onChange={(e) => setDeudor(e.target.value)}>
              {herederos.map((p) => (
                <option key={p.id} value={p.id}>{p.nombre}</option>
              ))}
            </select>
          </label>
        ) : (
          <p className="nota">Propones pagar tú.</p>
        )}
        <label>
          A quién le paga
          <select name="acreedor">
            {herederos.filter((p) => p.id !== deudor).map((p) => (
              <option key={p.id} value={p.id}>{p.nombre}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="dos">
        <label>
          Cuánto en total
          <input name="pesos" inputMode="numeric" required placeholder="500.000" />
        </label>
        <label>
          En cuántas cuotas
          <input name="cuotas" type="number" min={1} max={60} defaultValue={3} required />
        </label>
      </div>
      <label>
        Primera cuota vence
        <input name="vence" type="date" min={hoy} defaultValue={hoy} required />
      </label>
      {crear.isError && <p role="alert" className="error">{crear.error.message}</p>}
      <button type="submit" disabled={crear.isPending}>{crear.isPending ? 'Proponiendo…' : 'Proponer acuerdo'}</button>
    </form>
  );
}
