import { useState } from 'react';
import { type Fraccion, leerFraccion, restante, texto } from './fracciones.ts';

type Persona = { id: string; nombre: string; parte: Fraccion | null };
export type ParteEnviada = { participanteId: string } & Fraccion;

type Props = { personas: Persona[]; guardando: boolean; onGuardar: (partes: ParteEnviada[]) => void };

export function Reparto({ personas, guardando, onGuardar }: Props) {
  const [campos, setCampos] = useState<Record<string, string>>(() =>
    Object.fromEntries(personas.map((p) => [p.id, p.parte ? texto(p.parte) : ''])),
  );

  const leidas = personas.map((p) => ({ id: p.id, texto: campos[p.id] ?? '', parte: leerFraccion(campos[p.id] ?? '') }));
  const conError = (l: (typeof leidas)[number]) => l.texto.trim() !== '' && l.parte === null;
  const hayError = leidas.some(conError);
  const validas = leidas.flatMap((l) => (l.parte ? [{ participanteId: l.id, ...l.parte }] : []));
  const falta = restante(validas);
  const completo = !hayError && validas.length > 0 && falta.numerador === 0;

  const estado = hayError
    ? 'Escribe cada parte como 1/3, o déjala en blanco'
    : falta.numerador === 0
      ? 'Está completo: suma 1'
      : falta.numerador > 0
        ? `Falta repartir ${texto(falta)}`
        : `Se pasa por ${texto({ numerador: -falta.numerador, denominador: falta.denominador })}`;

  return (
    <form
      className="reparto"
      onSubmit={(e) => {
        e.preventDefault();
        if (completo) onGuardar(validas);
      }}
    >
      {personas.map((p, i) => (
        <label key={p.id}>
          <span>{p.nombre}</span>
          <input
            aria-label={`Parte de ${p.nombre}`}
            aria-invalid={conError(leidas[i])}
            inputMode="numeric"
            placeholder="1/3"
            value={campos[p.id] ?? ''}
            onChange={(e) => setCampos({ ...campos, [p.id]: e.target.value })}
          />
        </label>
      ))}
      <p role="status" className={completo ? 'estado ok' : 'estado'}>
        {estado}
      </p>
      <button type="submit" disabled={!completo || guardando}>
        {guardando ? 'Guardando…' : 'Guardar reparto'}
      </button>
    </form>
  );
}
