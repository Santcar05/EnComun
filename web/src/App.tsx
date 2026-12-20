import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link, Route, Routes } from 'react-router';
import { pedir, useCuenta } from './api/cliente.ts';
import { Acceso } from './paginas/Acceso.tsx';
import { Bienes } from './paginas/Bienes.tsx';
import { Casa } from './paginas/Casa.tsx';
import { Inicio } from './paginas/Inicio.tsx';
import { Invitacion } from './paginas/Invitacion.tsx';

/** Muestra su contenido solo con sesión abierta; si no, pide entrar. */
function ConSesion({ children }: { children: ReactNode }) {
  const cuenta = useCuenta();
  if (cuenta.isPending) return <p role="status">Cargando…</p>;
  return cuenta.data ? children : <Acceso aviso="Entra para ver tus casas." />;
}

function Portada() {
  const cuenta = useCuenta();
  if (cuenta.isPending) return <p role="status">Cargando…</p>;
  if (cuenta.data) return <Bienes />;
  return (
    <>
      <h1>Las cuentas de la casa, a la vista de todos</h1>
      <p className="entrada">Quién pagó, quién cobró y cuánto le debe cada heredero a los demás.</p>
      <Acceso />
    </>
  );
}

function Sesion() {
  const cuenta = useCuenta();
  const cliente = useQueryClient();
  const salir = useMutation({
    mutationFn: () => pedir('/auth/salir', 'POST'),
    onSuccess: () => {
      cliente.clear();
      cliente.setQueryData(['cuenta'], null);
    },
  });
  if (!cuenta.data) return null;
  return (
    <div className="sesion">
      <span>{cuenta.data.nombre}</span>
      <button type="button" className="secundario" onClick={() => salir.mutate()}>Salir</button>
    </div>
  );
}

export function App() {
  return (
    <div className="marco">
      <a className="saltar" href="#contenido">Ir al contenido</a>
      <header className="cabecera">
        <Link to="/" className="marca">EnComún</Link>
        <Sesion />
      </header>
      <main id="contenido" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<Portada />} />
          <Route path="/casa/:id" element={<ConSesion><Casa /></ConSesion>} />
          <Route path="/invitacion/:codigo" element={<Invitacion />} />
          <Route path="/estado" element={<Inicio />} />
          <Route path="*" element={<p>Esa página no existe. <Link to="/">Volver al inicio</Link></p>} />
        </Routes>
      </main>
    </div>
  );
}
