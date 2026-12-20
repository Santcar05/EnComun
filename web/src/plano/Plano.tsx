import { type CSSProperties } from 'react';
import { distribuir } from './distribuir.ts';
import { type Fraccion, texto } from './fracciones.ts';

type Persona = { id: string; nombre: string; parte: Fraccion | null; soyYo: boolean };

/** La casa vista desde arriba: cada cuarto ocupa lo que vale la parte de cada heredero. */
export function Plano({ personas }: { personas: Persona[] }) {
  const conParte = personas.filter((p) => p.parte);
  const cuartos = distribuir(conParte.map((p) => ({ id: p.id, peso: p.parte!.numerador / p.parte!.denominador })));

  if (cuartos.length === 0) {
    return (
      <div className="plano vacio">
        <p>Todavía no hay partes repartidas. Cuando se definan, cada cuarto de este plano ocupará lo que vale cada parte.</p>
      </div>
    );
  }

  return (
    <figure className="lamina-plano">
    <ul className="plano" aria-label="Plano de la casa: el tamaño de cada cuarto es la parte de cada heredero">
      {cuartos.map((c, i) => {
        const p = conParte.find((x) => x.id === c.id)!;
        const estilo = {
          left: `${c.x * 100}%`,
          top: `${c.y * 100}%`,
          width: `${c.ancho * 100}%`,
          height: `${c.alto * 100}%`,
          '--i': Math.min(i, 8),
        } as CSSProperties;
        return (
          <li key={c.id} className={p.soyYo ? 'cuarto yo' : 'cuarto'} style={estilo}>
            <b>{p.nombre}</b>
            <span className="parte">{texto(p.parte!)}</span>
          </li>
        );
      })}
    </ul>
    <figcaption className="rotulo">
      <span>Planta de partes</span>
      <span>{cuartos.length} {cuartos.length === 1 ? 'cuarto' : 'cuartos'} · suman 1</span>
    </figcaption>
    </figure>
  );
}
