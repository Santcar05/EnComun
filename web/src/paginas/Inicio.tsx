import { useQuery } from '@tanstack/react-query';
import { consultarSalud } from '../api/salud.ts';

export function Inicio() {
  const salud = useQuery({ queryKey: ['salud'], queryFn: consultarSalud });

  return (
    <>
      <h1>Las cuentas de la casa, a la vista de todos</h1>
      <p className="entrada">Quién pagó, quién cobró y cuánto le debe cada heredero a los demás.</p>

      <section className="lamina" aria-labelledby="titulo-estado">
        <h2 id="titulo-estado">Estado del sistema</h2>
        {/* La región existe desde el inicio para que los lectores de pantalla anuncien el cambio. */}
        <p role="status">
          {salud.isPending && 'Consultando el servidor…'}
          {salud.isSuccess && 'Servidor y base de datos conectados.'}
          {salud.isError && 'No pudimos conectar con el servidor.'}
        </p>
        {salud.isError && (
          <button type="button" onClick={() => void salud.refetch()}>
            Reintentar
          </button>
        )}
      </section>
    </>
  );
}
