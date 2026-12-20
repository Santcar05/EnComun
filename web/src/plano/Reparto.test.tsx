// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Reparto } from './Reparto.tsx';

const personas = [
  { id: 'a', nombre: 'Marta', parte: null },
  { id: 'b', nombre: 'Julián', parte: null },
  { id: 'c', nombre: 'Ana', parte: null },
];

function escribir(nombre: string, valor: string) {
  fireEvent.change(screen.getByLabelText(`Parte de ${nombre}`), { target: { value: valor } });
}

describe('Reparto', () => {
  afterEach(cleanup);

  it('avisa cuánto falta y no deja guardar hasta que suma exactamente 1', () => {
    const guardar = vi.fn();
    render(<Reparto personas={personas} guardando={false} onGuardar={guardar} />);
    const boton = screen.getByRole('button', { name: 'Guardar reparto' });
    expect(boton).toBeDisabled();
    expect(screen.getByText('Falta repartir 1')).toBeInTheDocument();

    escribir('Marta', '1/3');
    escribir('Julián', '1/3');
    expect(screen.getByText('Falta repartir 1/3')).toBeInTheDocument();
    expect(boton).toBeDisabled();

    escribir('Ana', '1/3');
    expect(screen.getByText('Está completo: suma 1')).toBeInTheDocument();
    expect(boton).toBeEnabled();

    fireEvent.click(boton);
    expect(guardar).toHaveBeenCalledWith([
      { participanteId: 'a', numerador: 1, denominador: 3 },
      { participanteId: 'b', numerador: 1, denominador: 3 },
      { participanteId: 'c', numerador: 1, denominador: 3 },
    ]);
  });

  it('avisa cuando se pasan y señala el campo con error', () => {
    render(<Reparto personas={personas} guardando={false} onGuardar={vi.fn()} />);
    escribir('Marta', '2/3');
    escribir('Julián', '2/3');
    expect(screen.getByText('Se pasa por 1/3')).toBeInTheDocument();
    escribir('Ana', 'mucho');
    expect(screen.getByLabelText('Parte de Ana')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('button', { name: 'Guardar reparto' })).toBeDisabled();
  });

  it('una persona sin parte se deja en blanco y no cuenta', () => {
    const guardar = vi.fn();
    render(<Reparto personas={personas} guardando={false} onGuardar={guardar} />);
    escribir('Marta', '1/2');
    escribir('Julián', '1/2');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar reparto' }));
    expect(guardar).toHaveBeenCalledWith([
      { participanteId: 'a', numerador: 1, denominador: 2 },
      { participanteId: 'b', numerador: 1, denominador: 2 },
    ]);
  });
});
