import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router';
import { pedir, useCuenta } from '../api/cliente.ts';
import { Acceso } from './Acceso.tsx';

export function Invitacion() {
  const { codigo = '' } = useParams();
  const cuenta = useCuenta();
  const navegar = useNavigate();
  const cliente = useQueryClient();
  const aceptar = useMutation({
    mutationFn: () => pedir<{ bienId: string }>('/invitaciones/aceptar', 'POST', { codigo }),
    onSuccess: async ({ bienId }) => {
      await cliente.invalidateQueries({ queryKey: ['bienes'] });
      await navegar(`/casa/${bienId}`);
    },
  });

  if (cuenta.isPending) return <p role="status">Cargando…</p>;
  if (!cuenta.data) return <Acceso aviso="Te invitaron a una casa. Entra o crea tu cuenta para aceptar la invitación." />;

  return (
    <>
      <h1>Te invitaron a una casa</h1>
      <p className="entrada">Al aceptar, verás las cuentas y tu parte. Esta invitación sirve una sola vez.</p>
      {aceptar.isError && <p role="alert" className="error">{aceptar.error.message}</p>}
      <button type="button" onClick={() => aceptar.mutate()} disabled={aceptar.isPending}>
        {aceptar.isPending ? 'Aceptando…' : 'Aceptar invitación'}
      </button>
    </>
  );
}
