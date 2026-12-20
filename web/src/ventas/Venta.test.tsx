// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Bien, Persona, Propuesta } from '../api/cliente.ts';
import { Venta } from './Venta.tsx';

const parte = (numerador: number, denominador: number) => ({ numerador, denominador });
const persona = (id: string, nombre: string, extra: Partial<Persona> = {}): Persona => ({ id, nombre, rol: 'HEREDERO', conCuenta: true, soyYo: false, parte: parte(1, 2), ...extra });
const casa = (miRol: Bien['miRol']): Bien => ({
  id: 'casa-1',
  nombre: 'Casa',
  ciudad: 'Bogotá',
  miRol,
  participantes: [persona('ana', 'Ana', { soyYo: true }), persona('beto', 'Beto')],
});

const propuestaVenta = (estado: Propuesta['estado']): Propuesta => ({
  id: 'p-venta',
  tipo: 'VENDER',
  titulo: 'Vender la casa',
  descripcion: null,
  mayoria: 'UNANIMIDAD',
  cierra: '2027-01-15',
  creadaPorId: 'ana',
  estado,
  conteo: { si: parte(1, 1), no: parte(0, 1), abstencion: parte(0, 1), pendiente: parte(0, 1) },
  miVoto: null,
  papeletas: [],
  uso: null,
});

const simulacion = {
  precio: 400_000,
  gastosVenta: 40_000,
  totalNeto: 360_000,
  herederos: [
    { participanteId: 'ana', nombre: 'Ana', parte: 180_000, saldo: 1000, neto: 181_000, debeAlCerrar: false },
    { participanteId: 'beto', nombre: 'Beto', parte: 180_000, saldo: -1000, neto: 179_000, debeAlCerrar: false },
  ],
};

function simular(opciones: { propuestas: Propuesta[]; venta?: unknown }) {
  const peticiones: Array<{ url: string; metodo: string; cuerpo: unknown }> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      peticiones.push({ url, metodo: init?.method ?? 'GET', cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (url.endsWith('/ventas/simulacion')) return new Response(JSON.stringify(simulacion), { status: 201 });
      if (url.endsWith('/ventas')) return new Response(JSON.stringify(init?.method === 'POST' ? { id: 'v1' } : { venta: opciones.venta ?? null }), { status: init?.method === 'POST' ? 201 : 200 });
      return new Response(JSON.stringify(opciones.propuestas), { status: 200 });
    }),
  );
  return peticiones;
}

function mostrar(c: Bien) {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={cliente}>
      <Venta casa={c} />
    </QueryClientProvider>,
  );
}

describe('Venta', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('simular muestra qué recibe cada heredero y cuánto se reparte en total', async () => {
    const peticiones = simular({ propuestas: [] });
    mostrar(casa('HEREDERO'));
    fireEvent.change(await screen.findByLabelText('Precio de venta'), { target: { value: '400.000' } });
    fireEvent.change(screen.getByLabelText('Gastos de la venta'), { target: { value: '40.000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simular' }));
    expect(await screen.findByText('$181.000')).toBeInTheDocument();
    expect(screen.getByText('$179.000')).toBeInTheDocument();
    expect(screen.getByText(/se reparte en total/)).toHaveTextContent('$360.000');
    expect(peticiones.find((p) => p.url.endsWith('/simulacion'))?.cuerpo).toEqual({ precio: 400_000, gastosVenta: 40_000 });
  });

  it('solo ofrece registrar la venta a quien administra y con una votación de venta aprobada', async () => {
    simular({ propuestas: [propuestaVenta('ABIERTA')] });
    mostrar(casa('ADMINISTRADOR'));
    await screen.findByLabelText('Precio de venta');
    expect(screen.queryByRole('button', { name: 'Registrar la venta' })).not.toBeInTheDocument();
    expect(screen.getByText(/necesita una votación de venta aprobada/)).toBeInTheDocument();
    cleanup();

    simular({ propuestas: [propuestaVenta('APROBADA')] });
    mostrar(casa('HEREDERO'));
    await screen.findByLabelText('Precio de venta');
    expect(screen.queryByRole('button', { name: 'Registrar la venta' })).not.toBeInTheDocument();
    cleanup();

    simular({ propuestas: [propuestaVenta('APROBADA')] });
    mostrar(casa('ADMINISTRADOR'));
    expect(await screen.findByRole('button', { name: 'Registrar la venta' })).toBeInTheDocument();
  });

  it('con la casa ya vendida lo dice y no deja volver a vender', async () => {
    simular({ propuestas: [propuestaVenta('APROBADA')], venta: { id: 'v1', propuestaId: 'p-venta', recibeId: 'ana', precio: 400_000, gastosVenta: 40_000, fecha: '2026-12-20' } });
    mostrar(casa('ADMINISTRADOR'));
    await waitFor(() => expect(screen.getByText(/La casa se vendió/)).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Registrar la venta' })).not.toBeInTheDocument();
  });
});
