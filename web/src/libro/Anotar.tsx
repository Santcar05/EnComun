import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { type Bien, pedir, pedirArchivo } from '../api/cliente.ts';
import { formatear, leerPesos } from './dinero.ts';
import { repartoVista } from './repartoVista.ts';

type Tipo = 'GASTO' | 'RENTA';

/** Formulario para anotar un gasto o una renta, con vista previa de cómo se reparte antes de guardar. */
export function Anotar({ casa }: { casa: Bien }) {
  const cliente = useQueryClient();
  const esAdmin = casa.miRol === 'ADMINISTRADOR';
  const yo = casa.participantes.find((p) => p.soyYo)!;
  const quienes = casa.participantes.filter((p) => p.rol !== 'ASESOR');
  const [tipo, setTipo] = useState<Tipo>('GASTO');
  const [valor, setValor] = useState('');
  const [quien, setQuien] = useState(yo.id);
  // Una clave por intento: si la petición se repite (mala señal, doble clic), el servidor no duplica el movimiento.
  const [clave, setClave] = useState(() => crypto.randomUUID());
  const [hoy] = useState(() => new Date().toISOString().slice(0, 10));

  const pesos = leerPesos(valor);
  const vista = useMemo(() => {
    const partes = casa.participantes
      .filter((p) => p.parte)
      .map((p, i) => ({ id: p.id, numerador: p.parte!.numerador, denominador: p.parte!.denominador, orden: i + 1 }));
    return pesos && partes.length ? repartoVista(pesos, partes) : null;
  }, [pesos, casa.participantes]);

  const guardar = useMutation({
    mutationFn: async (datos: { concepto: string; fecha: string; archivo: File | null }) => {
      const mov = await pedir<{ id: string }>(`/bienes/${casa.id}/movimientos`, 'POST', {
        tipo,
        concepto: datos.concepto,
        pesos,
        fecha: datos.fecha,
        hechoPorId: quien,
        claveIdempotencia: clave,
      });
      if (datos.archivo && datos.archivo.size > 0) {
        try {
          await pedirArchivo(`/bienes/${casa.id}/movimientos/${mov.id}/soportes`, datos.archivo);
        } catch (e) {
          throw new Error(`Se anotó el movimiento, pero no se pudo adjuntar el archivo: ${(e as Error).message}`);
        }
      }
    },
    onSettled: () => {
      void cliente.invalidateQueries({ queryKey: ['movimientos', casa.id] });
      void cliente.invalidateQueries({ queryKey: ['saldos', casa.id] });
    },
    onSuccess: () => {
      setClave(crypto.randomUUID());
      setValor('');
    },
  });

  const sinReparto = !casa.participantes.some((p) => p.parte);
  if (casa.miRol === 'ASESOR') return null;
  if (sinReparto) return <p className="nota">Para anotar movimientos, primero reparte las partes de la casa.</p>;

  return (
    <form
      className="anotar"
      onSubmit={(e) => {
        e.preventDefault();
        if (!pesos) return;
        const formulario = e.currentTarget;
        const f = new FormData(formulario);
        guardar.mutate(
          { concepto: String(f.get('concepto')), fecha: String(f.get('fecha')), archivo: f.get('archivo') as File | null },
          { onSuccess: () => formulario.reset() },
        );
      }}
    >
      <div className="dos">
        <label>
          Qué fue
          <select value={tipo} onChange={(e) => setTipo(e.target.value as Tipo)}>
            <option value="GASTO">Un gasto que se pagó</option>
            <option value="RENTA">Una renta que se cobró</option>
          </select>
        </label>
        {esAdmin && (
          <label>
            {tipo === 'GASTO' ? 'Quién pagó' : 'Quién cobró'}
            <select value={quien} onChange={(e) => setQuien(e.target.value)}>
              {quienes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <label>
        Concepto
        <input name="concepto" required maxLength={120} placeholder="Impuesto predial 2026" />
      </label>
      <div className="dos">
        <label>
          Valor en pesos
          <input
            inputMode="numeric"
            required
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            aria-invalid={valor !== '' && pesos === null}
            placeholder="2.400.000"
          />
        </label>
        <label>
          Fecha
          <input name="fecha" type="date" required defaultValue={hoy} max={hoy} />
        </label>
      </div>
      <label>
        Soporte (opcional: PDF, PNG o JPG, hasta 5 MB)
        <input name="archivo" type="file" accept="application/pdf,image/png,image/jpeg" />
      </label>

      {valor !== '' && pesos === null && <p className="error">Escribe un valor en pesos enteros, por ejemplo 2.400.000</p>}
      {vista && vista.size > 0 && (
        <div className="previa" aria-live="polite">
          <p>
            Se reparte así ({formatear(pesos!)}):
          </p>
          <ul>
            {quienes.map((p) => (
              <li key={p.id}>
                <span>{p.nombre}</span>
                <span className="mono">{formatear(vista.get(p.id) ?? 0)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {guardar.isError && <p role="alert" className="error">{guardar.error.message}</p>}
      {guardar.isSuccess && <p role="status" className="estado ok">Anotado en el libro.</p>}
      <button type="submit" disabled={!pesos || guardar.isPending}>
        {guardar.isPending ? 'Anotando…' : 'Anotar en el libro'}
      </button>
    </form>
  );
}
