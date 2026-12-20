import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { type Bien, pedir, type ResumenBien } from '../api/cliente.ts';

export function Bienes() {
  const navegar = useNavigate();
  const cliente = useQueryClient();
  const lista = useQuery({ queryKey: ['bienes'], queryFn: () => pedir<ResumenBien[]>('/bienes') });
  const crear = useMutation({
    mutationFn: (datos: { nombre: string; ciudad: string }) => pedir<Bien>('/bienes', 'POST', datos),
    onSuccess: async (bien) => {
      await cliente.invalidateQueries({ queryKey: ['bienes'] });
      await navegar(`/casa/${bien.id}`);
    },
  });

  return (
    <>
      <h1>Tus casas</h1>

      {lista.isPending && <p role="status">Cargando…</p>}
      {lista.isError && <p role="alert" className="error">No pudimos cargar tus casas. {lista.error.message}</p>}
      {lista.isSuccess && lista.data.length === 0 && (
        <p className="entrada">Todavía no hay ninguna. Crea la primera y luego invita a los demás herederos.</p>
      )}
      {lista.isSuccess && lista.data.length > 0 && (
        <ul className="filas">
          {lista.data.map((b) => (
            <li key={b.id}>
              <Link to={`/casa/${b.id}`}>
                <b>{b.nombre}</b>
                <span>{b.ciudad}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <section className="lamina" aria-labelledby="nueva">
        <h2 id="nueva">Nueva casa</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const datos = Object.fromEntries(new FormData(e.currentTarget)) as { nombre: string; ciudad: string };
            crear.mutate(datos);
          }}
        >
          <label>
            Cómo la llaman en la familia
            <input name="nombre" required maxLength={80} placeholder="Casa de Teusaquillo" />
          </label>
          <label>
            Ciudad
            <input name="ciudad" required maxLength={80} placeholder="Bogotá" />
          </label>
          {crear.isError && <p role="alert" className="error">{crear.error.message}</p>}
          <button type="submit" disabled={crear.isPending}>{crear.isPending ? 'Creando…' : 'Crear casa'}</button>
        </form>
      </section>
    </>
  );
}
