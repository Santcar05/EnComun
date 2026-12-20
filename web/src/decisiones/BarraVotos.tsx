import type { Parte, Propuesta } from '../api/cliente.ts';
import { texto } from '../plano/fracciones.ts';

const META = {
  SIMPLE: { posicion: 50, frase: 'más de 1/2 de las partes' },
  DOS_TERCIOS: { posicion: (2 / 3) * 100, frase: 'al menos 2/3 de las partes' },
  UNANIMIDAD: { posicion: 100, frase: 'todas las partes' },
} as const;

const porcentaje = (p: Parte) => (p.numerador / p.denominador) * 100;

/** Cada tramo mide lo que pesan los votos, no cuántas personas votaron. La marca indica cuánto hace falta a favor. */
export function BarraVotos({ conteo, mayoria }: { conteo: Propuesta['conteo']; mayoria: Propuesta['mayoria'] }) {
  const meta = META[mayoria];
  const descripcion =
    `A favor ${texto(conteo.si)}, en contra ${texto(conteo.no)}, abstención ${texto(conteo.abstencion)}, ` +
    `sin votar ${texto(conteo.pendiente)}. Para aprobar hace falta ${meta.frase}.`;

  return (
    <div className="barra-votos" role="img" aria-label={descripcion}>
      <div className="tramos">
        <span className="si" style={{ width: `${porcentaje(conteo.si)}%` }} />
        <span className="no" style={{ width: `${porcentaje(conteo.no)}%` }} />
        <span className="abstencion" style={{ width: `${porcentaje(conteo.abstencion)}%` }} />
      </div>
      <span className="meta" style={{ left: `${meta.posicion}%` }} aria-hidden="true" />
      <p className="leyenda" aria-hidden="true">
        <span>Sí {texto(conteo.si)}</span>
        <span>No {texto(conteo.no)}</span>
        <span>Abst. {texto(conteo.abstencion)}</span>
        <span>Sin votar {texto(conteo.pendiente)}</span>
      </p>
    </div>
  );
}
