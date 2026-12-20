import { useQuery } from '@tanstack/react-query';

export type Rol = 'HEREDERO' | 'ADMINISTRADOR' | 'ASESOR';
export type Cuenta = { id: string; correo: string; nombre: string };
export type Parte = { numerador: number; denominador: number };
export type Persona = { id: string; nombre: string; rol: Rol; conCuenta: boolean; soyYo: boolean; parte: Parte | null };
export type Bien = { id: string; nombre: string; ciudad: string; miRol: Rol; participantes: Persona[] };
export type ResumenBien = { id: string; nombre: string; ciudad: string };
export type Soporte = { id: string; nombre: string; tipo: string; tamano: number };
export type Disputa = {
  id: string;
  estado: 'ABIERTA' | 'RESUELTA' | 'RETIRADA';
  motivo: string;
  resolucion: string | null;
  abiertaPor: string;
  abiertaPorId: string;
};
export type Movimiento = {
  id: string;
  tipo: 'GASTO' | 'RENTA' | 'PAGO' | 'REVERSO';
  pesos: number;
  fecha: string;
  concepto: string;
  hechoPorId: string;
  hechoPor: string;
  registradoPor: string;
  registradoPorId: string;
  estado: 'vigente' | 'reversado' | 'reverso';
  paraId: string | null;
  para: string | null;
  disputas: Disputa[];
  soportes: Soporte[];
};
export type Transferencia = { de: string; a: string; pesos: number };
export type CuotaVista = { id: string; numero: number; vence: string; pesos: number; estado: 'PAGADA' | 'PENDIENTE' | 'VENCIDA' };
export type Acuerdo = {
  id: string;
  deudorId: string;
  acreedorId: string;
  creadoPorId: string;
  pesos: number;
  estado: 'PROPUESTO' | 'VIGENTE' | 'CANCELADO';
  situacion: 'PROPUESTO' | 'AL_DIA' | 'INCUMPLIDO' | 'CUMPLIDO' | 'CANCELADO';
  cuotas: CuotaVista[];
};
export type Saldo = { participanteId: string; pesos: number };
export type TipoPropuesta = 'ARRENDAR' | 'REPARAR' | 'VENDER' | 'USO_EXCLUSIVO' | 'OTRO';
export type Mayoria = 'SIMPLE' | 'DOS_TERCIOS' | 'UNANIMIDAD';
export type TipoVoto = 'SI' | 'NO' | 'ABSTENCION';
export type Propuesta = {
  id: string;
  tipo: TipoPropuesta;
  titulo: string;
  descripcion: string | null;
  mayoria: Mayoria;
  cierra: string;
  creadaPorId: string;
  estado: 'ABIERTA' | 'APROBADA' | 'RECHAZADA' | 'VENCIDA';
  conteo: { si: Parte; no: Parte; abstencion: Parte; pendiente: Parte };
  miVoto: TipoVoto | null;
  papeletas: Array<{ participanteId: string; nombre: string; peso: Parte; voto: TipoVoto | null }>;
  uso: { ocupanteId: string; canonMensual: number; desde: string; aplicadoId: string | null } | null;
};
export type Oferta = {
  id: string;
  vendedorId: string;
  compradorId: string;
  fraccion: Parte;
  precio: number;
  estado: 'PROPUESTA' | 'ACEPTADA' | 'RECHAZADA' | 'CANCELADA';
  creadaPorId: string;
};
export type Uso = {
  id: string;
  propuestaId: string;
  ocupanteId: string;
  ocupante: string;
  canon: number;
  desde: string;
  hasta: string | null;
  cobrosHechos: number;
  cobrosPendientes: number;
};

export class ErrorApi extends Error {
  readonly estado: number;

  constructor(estado: number, mensaje: string) {
    super(mensaje);
    this.estado = estado;
  }
}

export async function pedir<T>(ruta: string, metodo = 'GET', cuerpo?: unknown): Promise<T> {
  const r = await fetch(`/api${ruta}`, {
    method: metodo,
    headers: cuerpo === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  if (!r.ok) {
    const datos = (await r.json().catch(() => ({}))) as { message?: string | string[] };
    const mensaje = Array.isArray(datos.message) ? datos.message.join('. ') : (datos.message ?? 'Algo salió mal');
    throw new ErrorApi(r.status, mensaje);
  }
  return r.status === 204 ? (undefined as T) : ((await r.json()) as T);
}

/** Sube un archivo como multipart. El navegador pone solo el Content-Type con su separador. */
export async function pedirArchivo<T>(ruta: string, archivo: File): Promise<T> {
  const cuerpo = new FormData();
  cuerpo.append('archivo', archivo);
  const r = await fetch(`/api${ruta}`, { method: 'POST', body: cuerpo });
  if (!r.ok) {
    const datos = (await r.json().catch(() => ({}))) as { message?: string | string[] };
    throw new ErrorApi(r.status, Array.isArray(datos.message) ? datos.message.join('. ') : (datos.message ?? 'Algo salió mal'));
  }
  return (await r.json()) as T;
}

/** La cuenta de quien tiene la sesión abierta; null si no la hay. */
export function useCuenta() {
  return useQuery({
    queryKey: ['cuenta'],
    queryFn: async () => {
      try {
        return await pedir<Cuenta>('/auth/yo');
      } catch (e) {
        if (e instanceof ErrorApi && e.estado === 401) return null;
        throw e;
      }
    },
    staleTime: Infinity,
  });
}
