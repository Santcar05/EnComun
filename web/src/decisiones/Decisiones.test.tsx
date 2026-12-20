// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Bien, Persona, Propuesta } from '../api/cliente.ts';
import { Decisiones } from './Decisiones.tsx';

const parte = (numerador: number, denominador: number) => ({ numerador, denominador });
const persona = (id: string, nombre: string, extra: Partial<Persona> = {}): Persona => ({
  id,
  nombre,
  rol: 'HEREDERO',
  conCuenta: true,
  soyYo: false,
  parte: parte(1, 2),
  ...extra,
});
const casa = (miRol: Bien['miRol'] = 'HEREDERO'): Bien => ({
  id: 'casa-1',
  nombre: 'Casa',
  ciudad: 'Bogotá',
  miRol,
  participantes: [persona('ana', 'Ana'), persona('beto', 'Beto', { soyYo: true })],
});

const abierta: Propuesta = {
  id: 'p1',
  tipo: 'REPARAR',
  titulo: 'Cambiar la cubierta',
  descripcion: 'La actual gotea',
  mayoria: 'SIMPLE',
  cierra: '2027-01-15',
  creadaPorId: 'ana',
  estado: 'ABIERTA',
  conteo: { si: parte(1, 2), no: parte(0, 1), abstencion: parte(0, 1), pendiente: parte(1, 2) },
  miVoto: null,
  papeletas: [
    { participanteId: 'ana', nombre: 'Ana', peso: parte(1, 2), voto: 'SI' },
    { participanteId: 'beto', nombre: 'Beto', peso: parte(1, 2), voto: null },
  ],
  uso: null,
};

function simular(propuestas: Propuesta[]) {
  const peticiones: Array<{ url: string; metodo: string; cuerpo: unknown }> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      peticiones.push({ url, metodo: init?.method ?? 'GET', cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined });
      return new Response(JSON.stringify(init?.method === 'POST' ? abierta : propuestas), { status: init?.method === 'POST' ? 201 : 200 });
    }),
  );
  return peticiones;
}

function mostrar(c: Bien) {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={cliente}>
      <Decisiones casa={c} />
    </QueryClientProvider>,
  );
}

describe('Decisiones', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('muestra el título, quién ha votado y una barra que se lee con lector de pantalla', async () => {
    simular([abierta]);
    mostrar(casa());
    expect(await screen.findByText('Cambiar la cubierta')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /A favor 1\/2, en contra 0, abstención 0, sin votar 1\/2\. Para aprobar hace falta más de 1\/2 de las partes/ })).toBeInTheDocument();
    expect(screen.getByText('Ana (1/2): sí')).toBeInTheDocument();
    expect(screen.getByText('Beto (1/2): sin votar')).toBeInTheDocument();
  });

  it('quien tiene parte vota con un clic y el voto viaja al servidor', async () => {
    const peticiones = simular([abierta]);
    mostrar(casa());
    fireEvent.click(await screen.findByRole('button', { name: 'A favor' }));
    await waitFor(() => expect(peticiones.some((p) => p.metodo === 'POST')).toBe(true));
    const envio = peticiones.find((p) => p.metodo === 'POST')!;
    expect(envio.url).toBe('/api/bienes/casa-1/propuestas/p1/voto');
    expect(envio.cuerpo).toEqual({ voto: 'SI' });
  });

  it('una votación cerrada no ofrece botones de voto', async () => {
    simular([{ ...abierta, estado: 'APROBADA' }]);
    mostrar(casa());
    await screen.findByText('Cambiar la cubierta');
    expect(screen.queryByRole('button', { name: 'A favor' })).not.toBeInTheDocument();
    expect(screen.getByText('Aprobada')).toBeInTheDocument();
  });

  it('solo quien administra puede aplicar un uso exclusivo aprobado', async () => {
    const uso = { ...abierta, tipo: 'USO_EXCLUSIVO' as const, estado: 'APROBADA' as const, uso: { ocupanteId: 'beto', canonMensual: 300_000, desde: '2026-10-15', aplicadoId: null } };
    simular([uso]);
    mostrar(casa('HEREDERO'));
    await screen.findByText('Cambiar la cubierta');
    expect(screen.queryByRole('button', { name: 'Aplicar el uso exclusivo' })).not.toBeInTheDocument();
    cleanup();
    simular([uso]);
    mostrar(casa('ADMINISTRADOR'));
    expect(await screen.findByRole('button', { name: 'Aplicar el uso exclusivo' })).toBeInTheDocument();
  });
});
