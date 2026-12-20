// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Bien, Persona } from '../api/cliente.ts';
import { Paz } from './Paz.tsx';

const persona = (id: string, nombre: string, extra: Partial<Persona> = {}): Persona => ({
  id,
  nombre,
  rol: 'HEREDERO',
  conCuenta: true,
  soyYo: false,
  parte: { numerador: 1, denominador: 2 },
  ...extra,
});

const casa = (yo: 'ana' | 'beto', miRol: Bien['miRol']): Bien => ({
  id: 'casa-1',
  nombre: 'Casa',
  ciudad: 'Bogotá',
  miRol,
  participantes: [persona('ana', 'Ana', { soyYo: yo === 'ana' }), persona('beto', 'Beto', { soyYo: yo === 'beto' })],
});

function simular(transferencias: unknown[]) {
  const peticiones: Array<{ url: string; metodo: string; cuerpo: unknown }> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      peticiones.push({ url, metodo: init?.method ?? 'GET', cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (init?.method === 'POST') return new Response(JSON.stringify({ id: 'mov-1' }), { status: 201 });
      return new Response(JSON.stringify(transferencias), { status: 200 });
    }),
  );
  return peticiones;
}

function mostrar(c: Bien) {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={cliente}>
      <Paz casa={c} />
    </QueryClientProvider>,
  );
}

describe('Paz', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('dice quién le paga a quién y cuánto', async () => {
    simular([{ de: 'beto', a: 'ana', pesos: 500_000 }]);
    mostrar(casa('beto', 'HEREDERO'));
    expect(await screen.findByText('Beto le paga a Ana')).toBeInTheDocument();
    expect(screen.getByText('$500.000')).toBeInTheDocument();
  });

  it('quien debe puede registrar su pago, con una clave de idempotencia', async () => {
    const peticiones = simular([{ de: 'beto', a: 'ana', pesos: 500_000 }]);
    mostrar(casa('beto', 'HEREDERO'));
    fireEvent.click(await screen.findByRole('button', { name: 'Registrar este pago' }));
    await waitFor(() => expect(peticiones.some((p) => p.metodo === 'POST')).toBe(true));
    const envio = peticiones.find((p) => p.metodo === 'POST')!;
    expect(envio.url).toBe('/api/bienes/casa-1/movimientos');
    expect(envio.cuerpo).toMatchObject({ tipo: 'PAGO', pesos: 500_000, hechoPorId: 'beto', paraId: 'ana' });
    expect((envio.cuerpo as { claveIdempotencia: string }).claveIdempotencia).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('quien recibe no ve el botón, pero quien administra sí', async () => {
    simular([{ de: 'beto', a: 'ana', pesos: 500_000 }]);
    mostrar(casa('ana', 'HEREDERO'));
    await screen.findByText('Beto le paga a Ana');
    expect(screen.queryByRole('button', { name: 'Registrar este pago' })).not.toBeInTheDocument();
    cleanup();
    simular([{ de: 'beto', a: 'ana', pesos: 500_000 }]);
    mostrar(casa('ana', 'ADMINISTRADOR'));
    expect(await screen.findByRole('button', { name: 'Registrar este pago' })).toBeInTheDocument();
  });

  it('con todos a paz lo dice', async () => {
    simular([]);
    mostrar(casa('ana', 'HEREDERO'));
    expect(await screen.findByText('Todos están a paz: no hay pagos pendientes.')).toBeInTheDocument();
  });
});
