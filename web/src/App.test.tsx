// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.tsx';

function abrir(respuestaSesion: Response) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuestaSesion));
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('App y la sesión', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('sin sesión (401) ofrece entrar o crear la cuenta', async () => {
    abrir(new Response('{}', { status: 401 }));
    expect(await screen.findByRole('button', { name: 'Crear cuenta' })).toBeInTheDocument();
  });

  it('si el servidor falla no finge que la sesión se cerró: avisa y deja reintentar', async () => {
    abrir(new Response('{}', { status: 503 }));
    expect(await screen.findByText(/No pudimos conectar con el servidor/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Crear cuenta' })).not.toBeInTheDocument();
  });

  it('con sesión muestra el nombre y el botón de salir', async () => {
    abrir(new Response(JSON.stringify({ id: '1', correo: 'a@b.co', nombre: 'Marta' }), { status: 200 }));
    expect(await screen.findByText('Marta')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Salir' })).toBeInTheDocument();
  });
});
