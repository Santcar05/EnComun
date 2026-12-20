import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { type Bien, type Mayoria, pedir, type Propuesta, type TipoPropuesta, type TipoVoto } from '../api/cliente.ts';
import { formatear, leerPesos } from '../libro/dinero.ts';
import { useRefrescarLibro } from '../libro/useRefrescarLibro.ts';
import { texto } from '../plano/fracciones.ts';
import { BarraVotos } from './BarraVotos.tsx';

const TIPOS: Record<TipoPropuesta, string> = {
  REPARAR: 'Reparar o mejorar',
  ARRENDAR: 'Arrendar',
  VENDER: 'Vender',
  USO_EXCLUSIVO: 'Que un heredero ocupe el bien',
  OTRO: 'Otra decisión',
};
const MAYORIAS: Record<Mayoria, string> = { SIMPLE: 'Más de la mitad', DOS_TERCIOS: 'Dos tercios', UNANIMIDAD: 'Todos' };
/** Valor sugerido: vender o cederle el uso a alguien afecta a todos, así que pide más que arreglar un techo. */
const SUGERIDA: Record<TipoPropuesta, Mayoria> = { REPARAR: 'SIMPLE', ARRENDAR: 'SIMPLE', OTRO: 'SIMPLE', USO_EXCLUSIVO: 'DOS_TERCIOS', VENDER: 'UNANIMIDAD' };
const ESTADO = { ABIERTA: 'Abierta', APROBADA: 'Aprobada', RECHAZADA: 'Rechazada', VENCIDA: 'Venció sin decisión' } as const;
const VOTO_TEXTO = { SI: 'sí', NO: 'no', ABSTENCION: 'se abstuvo' } as const;
const fecha = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const dia = (iso: string) => fecha.format(new Date(`${iso}T00:00:00Z`)).replaceAll(' de ', ' ');

export function Decisiones({ casa }: { casa: Bien }) {
  const lista = useQuery({ queryKey: ['propuestas', casa.id], queryFn: () => pedir<Propuesta[]>(`/bienes/${casa.id}/propuestas`) });

  return (
    <>
      {lista.isPending && <p role="status">Cargando decisiones…</p>}
      {lista.isError && <p role="alert" className="error">No pudimos cargar las decisiones. {lista.error.message}</p>}
      {lista.isSuccess && lista.data.length === 0 && (
        <p className="nota">Las decisiones que afectan a todos (reparar, arrendar, vender) se votan aquí, y cada voto pesa lo que vale la parte de quien vota.</p>
      )}
      {lista.isSuccess && lista.data.length > 0 && (
        <ul className="propuestas">
          {lista.data.map((p) => (
            <Tarjeta key={p.id} p={p} casa={casa} />
          ))}
        </ul>
      )}
      {casa.miRol !== 'ASESOR' && (
        <details className="proponer">
          <summary>Abrir una votación</summary>
          <NuevaPropuesta casa={casa} />
        </details>
      )}
    </>
  );
}

function Tarjeta({ p, casa }: { p: Propuesta; casa: Bien }) {
  const refrescar = useRefrescarLibro(casa.id);
  const yo = casa.participantes.find((x) => x.soyYo)!;
  const puedoVotar = p.estado === 'ABIERTA' && p.papeletas.some((x) => x.participanteId === yo.id);
  const ocupante = p.uso && casa.participantes.find((x) => x.id === p.uso!.ocupanteId)?.nombre;

  const votar = useMutation({
    mutationFn: (voto: TipoVoto) => pedir(`/bienes/${casa.id}/propuestas/${p.id}/voto`, 'POST', { voto }),
    onSuccess: refrescar,
  });
  const aplicar = useMutation({ mutationFn: () => pedir(`/bienes/${casa.id}/propuestas/${p.id}/aplicar`, 'POST'), onSuccess: refrescar });

  return (
    <li className={`propuesta ${p.estado.toLowerCase()}`}>
      <header>
        <b>{p.titulo}</b>
        <span className="estado-propuesta">{ESTADO[p.estado]}</span>
      </header>
      <p className="meta-propuesta">
        {TIPOS[p.tipo]} · {MAYORIAS[p.mayoria]} · {p.estado === 'ABIERTA' ? `cierra el ${dia(p.cierra)}` : `plazo: ${dia(p.cierra)}`}
      </p>
      {p.descripcion && <p>{p.descripcion}</p>}
      {p.uso && (
        <p className="meta-propuesta">
          {ocupante ?? 'Alguien'} ocuparía la casa desde el {dia(p.uso.desde)} y compensaría {formatear(p.uso.canonMensual)} al mes.
        </p>
      )}
      <BarraVotos conteo={p.conteo} mayoria={p.mayoria} />
      <ul className="papeletas">
        {p.papeletas.map((x) => (
          <li key={x.participanteId}>{x.nombre} ({texto(x.peso)}): {x.voto ? VOTO_TEXTO[x.voto] : 'sin votar'}</li>
        ))}
      </ul>
      {puedoVotar && (
        <div className="votos" role="group" aria-label="Tu voto">
          {(['SI', 'NO', 'ABSTENCION'] as const).map((v) => (
            <button key={v} type="button" aria-pressed={p.miVoto === v} className="secundario" disabled={votar.isPending} onClick={() => votar.mutate(v)}>
              {v === 'SI' ? 'A favor' : v === 'NO' ? 'En contra' : 'Me abstengo'}
            </button>
          ))}
        </div>
      )}
      {p.tipo === 'USO_EXCLUSIVO' && p.estado === 'APROBADA' && !p.uso?.aplicadoId && casa.miRol === 'ADMINISTRADOR' && (
        <button type="button" disabled={aplicar.isPending} onClick={() => aplicar.mutate()}>Aplicar el uso exclusivo</button>
      )}
      {p.uso?.aplicadoId && <p className="meta-propuesta">Uso exclusivo aplicado: se cobra desde el panel de abajo.</p>}
      {(votar.isError || aplicar.isError) && <p role="alert" className="error">{(votar.error ?? aplicar.error)!.message}</p>}
    </li>
  );
}

function NuevaPropuesta({ casa }: { casa: Bien }) {
  const refrescar = useRefrescarLibro(casa.id);
  const [tipo, setTipo] = useState<TipoPropuesta>('REPARAR');
  const [mayoria, setMayoria] = useState<Mayoria>('SIMPLE');
  const [hoy] = useState(() => new Date().toISOString().slice(0, 10));
  const [en14] = useState(() => new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10));
  const conParte = casa.participantes.filter((x) => x.parte && x.rol !== 'ASESOR');

  const crear = useMutation({ mutationFn: (cuerpo: unknown) => pedir(`/bienes/${casa.id}/propuestas`, 'POST', cuerpo), onSuccess: refrescar });

  return (
    <form
      className="anotar"
      onSubmit={(e) => {
        e.preventDefault();
        const formulario = e.currentTarget;
        const f = new FormData(formulario);
        const canon = leerPesos(String(f.get('canon') ?? ''));
        crear.mutate(
          {
            tipo,
            mayoria,
            titulo: String(f.get('titulo')),
            descripcion: String(f.get('descripcion') ?? '') || undefined,
            cierra: String(f.get('cierra')),
            uso: tipo === 'USO_EXCLUSIVO' && canon ? { ocupanteId: String(f.get('ocupante')), canonMensual: canon, desde: String(f.get('desde')) } : undefined,
          },
          { onSuccess: () => formulario.reset() },
        );
      }}
    >
      <div className="dos">
        <label>
          Qué se decide
          <select
            value={tipo}
            onChange={(e) => {
              const nuevo = e.target.value as TipoPropuesta;
              setTipo(nuevo);
              setMayoria(SUGERIDA[nuevo]);
            }}
          >
            {Object.entries(TIPOS).map(([v, t]) => (
              <option key={v} value={v}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          Cuánto se necesita
          <select value={mayoria} onChange={(e) => setMayoria(e.target.value as Mayoria)}>
            {Object.entries(MAYORIAS).map(([v, t]) => (
              <option key={v} value={v}>{t}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Título
        <input name="titulo" required maxLength={120} placeholder="Cambiar la cubierta" />
      </label>
      <label>
        Detalle (opcional)
        <input name="descripcion" maxLength={1000} />
      </label>
      <label>
        Se vota hasta
        <input name="cierra" type="date" required min={hoy} defaultValue={en14} />
      </label>
      {tipo === 'USO_EXCLUSIVO' && (
        <>
          <div className="dos">
            <label>
              Quién ocuparía el bien
              <select name="ocupante">
                {conParte.map((x) => (
                  <option key={x.id} value={x.id}>{x.nombre}</option>
                ))}
              </select>
            </label>
            <label>
              Compensación al mes
              <input name="canon" inputMode="numeric" required placeholder="1.200.000" />
            </label>
          </div>
          <label>
            Desde
            <input name="desde" type="date" required defaultValue={hoy} />
          </label>
        </>
      )}
      {crear.isError && <p role="alert" className="error">{crear.error.message}</p>}
      <button type="submit" disabled={crear.isPending}>{crear.isPending ? 'Abriendo…' : 'Abrir la votación'}</button>
    </form>
  );
}
