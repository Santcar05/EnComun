import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams } from 'react-router';
import { type Bien, pedir, type Persona, type Rol, type Saldo, type Uso } from '../api/cliente.ts';
import { Acuerdos } from '../acuerdos/Acuerdos.tsx';
import { Decisiones } from '../decisiones/Decisiones.tsx';
import { Usos } from '../decisiones/Usos.tsx';
import { Anotar } from '../libro/Anotar.tsx';
import { Libro } from '../libro/Libro.tsx';
import { Paz } from '../pagos/Paz.tsx';
import { Compras } from '../ventas/Compras.tsx';
import { Venta } from '../ventas/Venta.tsx';
import { Plano } from '../plano/Plano.tsx';
import { Reparto, type ParteEnviada } from '../plano/Reparto.tsx';

const ROL: Record<Rol, string> = { HEREDERO: 'Heredero', ADMINISTRADOR: 'Administra', ASESOR: 'Asesor' };

export function Casa() {
  const { id = '' } = useParams();
  const cliente = useQueryClient();
  const bien = useQuery({ queryKey: ['bien', id], queryFn: () => pedir<Bien>(`/bienes/${id}`), retry: false });
  const alCambiar = (nuevo: Bien) => cliente.setQueryData(['bien', id], nuevo);
  const usos = useQuery({
    queryKey: ['usos', id],
    queryFn: () => pedir<Uso[]>(`/bienes/${id}/usos`),
    enabled: bien.isSuccess,
  });
  const saldos = useQuery({
    queryKey: ['saldos', id],
    queryFn: () => pedir<Saldo[]>(`/bienes/${id}/saldos`),
    enabled: bien.isSuccess,
  });

  const repartir = useMutation({
    mutationFn: (partes: ParteEnviada[]) => pedir<Bien>(`/bienes/${id}/participaciones`, 'PUT', { partes }),
    onSuccess: alCambiar,
  });
  const agregar = useMutation({
    mutationFn: (datos: { nombre: string; rol: Rol }) => pedir(`/bienes/${id}/participantes`, 'POST', datos),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ['bien', id] }),
  });

  if (bien.isPending) return <p role="status">Cargando la casa…</p>;
  if (bien.isError) return <p role="alert" className="error">No encontramos esa casa. Puede que no participes en ella.</p>;

  const casa = bien.data;
  const administro = casa.miRol === 'ADMINISTRADOR';
  const conParte = casa.participantes.filter((p) => p.rol !== 'ASESOR');

  return (
    <>
      <h1 className="titulo-casa">{casa.nombre}</h1>
      <p className="entrada">
        {casa.ciudad} ·{' '}
        <a className="descarga" href={`/api/bienes/${id}/informe`} download>
          Descargar el estado de cuentas (PDF)
        </a>
      </p>

      <div className="casa">
        <div className="principal">
          <section aria-labelledby="titulo-plano">
            <h2 id="titulo-plano">Cada cuarto ocupa lo que vale la parte de cada quien</h2>
            <Plano
              personas={casa.participantes}
              saldos={saldos.data && Object.fromEntries(saldos.data.map((s) => [s.participanteId, s.pesos]))}
              ocupantes={usos.data?.filter((u) => !u.hasta).map((u) => u.ocupanteId)}
            />
          </section>

          <section className="lamina" aria-labelledby="titulo-paz">
            <h2 id="titulo-paz">Para quedar a paz</h2>
            <Paz casa={casa} />
          </section>

          <section className="lamina" aria-labelledby="titulo-anotar">
            <h2 id="titulo-anotar">Anotar un gasto o una renta</h2>
            <Anotar casa={casa} />
          </section>

          <section aria-labelledby="titulo-libro">
            <h2 id="titulo-libro">Libro de movimientos</h2>
            <Libro casa={casa} />
          </section>

          <section aria-labelledby="titulo-acuerdos">
            <h2 id="titulo-acuerdos">Acuerdos de pago</h2>
            <Acuerdos casa={casa} />
          </section>

          <section aria-labelledby="titulo-decisiones">
            <h2 id="titulo-decisiones">Decisiones</h2>
            <Decisiones casa={casa} />
          </section>

          <section aria-labelledby="titulo-usos">
            <h2 id="titulo-usos">Uso exclusivo</h2>
            <Usos casa={casa} />
          </section>

          <section aria-labelledby="titulo-compras">
            <h2 id="titulo-compras">Comprar la parte de otro</h2>
            <Compras casa={casa} />
          </section>

          <section aria-labelledby="titulo-venta">
            <h2 id="titulo-venta">Vender la casa</h2>
            <Venta casa={casa} />
          </section>
        </div>

        <aside>
          <section className="lamina" aria-labelledby="titulo-personas">
            <h2 id="titulo-personas">Quiénes participan</h2>
            <ul className="personas">
              {casa.participantes.map((p) => (
                <FilaPersona key={p.id} persona={p} bienId={id} puedeInvitar={administro} />
              ))}
            </ul>
          </section>

          {administro && (
            <>
              <section className="lamina" aria-labelledby="titulo-agregar">
                <h2 id="titulo-agregar">Agregar a alguien</h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = e.currentTarget;
                    const datos = Object.fromEntries(new FormData(f)) as { nombre: string; rol: Rol };
                    agregar.mutate(datos, { onSuccess: () => f.reset() });
                  }}
                >
                  <label>
                    Nombre
                    <input name="nombre" required maxLength={80} />
                  </label>
                  <label>
                    Papel
                    <select name="rol" defaultValue="HEREDERO">
                      <option value="HEREDERO">Heredero</option>
                      <option value="ADMINISTRADOR">Administra el bien</option>
                      <option value="ASESOR">Asesor (solo consulta)</option>
                    </select>
                  </label>
                  {agregar.isError && <p role="alert" className="error">{agregar.error.message}</p>}
                  <button type="submit" disabled={agregar.isPending}>Agregar</button>
                </form>
              </section>

              <section className="lamina" aria-labelledby="titulo-reparto">
                <h2 id="titulo-reparto">Repartir las partes</h2>
                {/* La clave reinicia el formulario cuando el servidor devuelve un reparto nuevo. */}
                <Reparto
                  key={casa.participantes.map((p) => `${p.id}:${p.parte?.numerador}/${p.parte?.denominador}`).join()}
                  personas={conParte.map((p) => ({ id: p.id, nombre: p.nombre, parte: p.parte }))}
                  guardando={repartir.isPending}
                  onGuardar={(partes) => repartir.mutate(partes)}
                />
                {repartir.isError && <p role="alert" className="error">{repartir.error.message}</p>}
              </section>
            </>
          )}
        </aside>
      </div>
    </>
  );
}

function FilaPersona({ persona, bienId, puedeInvitar }: { persona: Persona; bienId: string; puedeInvitar: boolean }) {
  const [enlace, setEnlace] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const invitar = useMutation({
    mutationFn: () => pedir<{ codigo: string }>(`/bienes/${bienId}/participantes/${persona.id}/invitacion`, 'POST'),
    onSuccess: ({ codigo }) => setEnlace(`${location.origin}/invitacion/${codigo}`),
  });

  return (
    <li>
      <div>
        <b>{persona.nombre}</b>
        {persona.soyYo && <span className="etiqueta"> (tú)</span>}
        <span className="rol">{ROL[persona.rol]}{persona.conCuenta ? '' : ' · sin cuenta aún'}</span>
      </div>
      {puedeInvitar && !persona.conCuenta && !enlace && (
        <button type="button" className="secundario" onClick={() => invitar.mutate()} disabled={invitar.isPending}>
          Invitar
        </button>
      )}
      {enlace && (
        <div className="enlace">
          <input readOnly value={enlace} aria-label={`Enlace de invitación para ${persona.nombre}`} onFocus={(e) => e.currentTarget.select()} />
          <button
            type="button"
            className="secundario"
            onClick={() => void navigator.clipboard.writeText(enlace).then(() => setCopiado(true))}
          >
            {copiado ? 'Copiado' : 'Copiar'}
          </button>
          <small>Sirve una vez y vence en 7 días. Compártelo solo con {persona.nombre}.</small>
        </div>
      )}
      {invitar.isError && <p role="alert" className="error">{invitar.error.message}</p>}
    </li>
  );
}
