import { type CSSProperties } from 'react';
import { formatear } from '../libro/dinero.ts';
import { distribuir } from './distribuir.ts';
import { type Fraccion, texto } from './fracciones.ts';

type Persona = { id: string; nombre: string; parte: Fraccion | null; soyYo: boolean };

/**
 * La casa vista desde arriba: cada cuarto ocupa lo que vale la parte de cada heredero.
 * Con saldos, el cuarto se llena desde abajo: azul si le deben, ocre si debe.
 */
export function Plano({ personas, saldos, ocupantes = [] }: { personas: Persona[]; saldos?: Record<string, number>; ocupantes?: string[] }) {
  const conParte = personas.filter((p) => p.parte);
  const cuartos = distribuir(conParte.map((p) => ({ id: p.id, peso: p.parte!.numerador / p.parte!.denominador })));

  if (cuartos.length === 0) {
    return (
      <div className="plano vacio">
        <p>Todavía no hay partes repartidas. Cuando se definan, cada cuarto de este plano ocupará lo que vale cada parte.</p>
      </div>
    );
  }

  const mayor = Math.max(1, ...cuartos.map((c) => Math.abs(saldos?.[c.id] ?? 0)));

  return (
    <figure className="lamina-plano">
      <ul className="plano" aria-label="Plano de la casa: el tamaño de cada cuarto es la parte de cada heredero">
        {cuartos.map((c, i) => {
          const p = conParte.find((x) => x.id === c.id)!;
          const saldo = saldos?.[c.id];
          const estilo = {
            left: `${c.x * 100}%`,
            top: `${c.y * 100}%`,
            width: `${c.ancho * 100}%`,
            height: `${c.alto * 100}%`,
            '--i': Math.min(i, 8),
            '--nivel': saldo ? Math.abs(saldo) / mayor : 0,
          } as CSSProperties;
          const ocupa = ocupantes.includes(c.id);
          const clase = ['cuarto', p.soyYo && 'yo', ocupa && 'ocupa', saldo && (saldo < 0 ? 'debe' : 'recibe')].filter(Boolean).join(' ');
          return (
            <li key={c.id} className={clase} style={estilo}>
              <span className="relleno" aria-hidden="true" />
              <span className="encabezado">
                <b>{p.nombre}</b>
                {ocupa && <span className="etiqueta-ocupa">Ocupa la casa</span>}
              </span>
              <span className="pie">
                {saldo !== undefined && (
                  <span className="saldo">{saldo === 0 ? 'A paz' : `${saldo < 0 ? 'Debe' : 'Le deben'} ${formatear(saldo)}`}</span>
                )}
                <span className="parte">{texto(p.parte!)}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <figcaption className="rotulo">
        <span>Planta de partes</span>
        <span>
          {cuartos.length} {cuartos.length === 1 ? 'cuarto' : 'cuartos'} · suman 1
        </span>
      </figcaption>
    </figure>
  );
}
