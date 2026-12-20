import { useQueryClient } from '@tanstack/react-query';

/** Tras cualquier cambio en el libro se refrescan los movimientos, los saldos, los pagos sugeridos y los acuerdos. */
export function useRefrescarLibro(bienId: string) {
  const cliente = useQueryClient();
  return () => {
    for (const clave of ['movimientos', 'saldos', 'transferencias', 'acuerdos', 'propuestas', 'usos', 'ofertas', 'venta', 'bien']) {
      void cliente.invalidateQueries({ queryKey: [clave, bienId] });
    }
  };
}
