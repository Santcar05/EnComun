// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Inicio } from './Inicio.tsx';

function mostrar() {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={cliente}>
      <Inicio />
    </QueryClientProvider>,
  );
}

const responder = (status: number, cuerpo: unknown) =>
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(cuerpo), { status })));

describe('Inicio', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('avisa que el servidor y la base responden', async () => {
    responder(200, { estado: 'ok', base: 'ok' });
    mostrar();
    expect(await screen.findByText('Servidor y base de datos conectados.')).toBeInTheDocument();
  });

  it('explica el fallo y deja reintentar', async () => {
    responder(503, { estado: 'error', base: 'sin conexión' });
    mostrar();
    expect(await screen.findByText('No pudimos conectar con el servidor.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
  });
});
