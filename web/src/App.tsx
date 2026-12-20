import { Link, Route, Routes } from 'react-router';
import { Inicio } from './paginas/Inicio.tsx';

export function App() {
  return (
    <div className="marco">
      <a className="saltar" href="#contenido">Ir al contenido</a>
      <header className="cabecera">
        <Link to="/" className="marca">EnComún</Link>
      </header>
      <main id="contenido" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<Inicio />} />
          <Route path="*" element={<p>Esa página no existe. <Link to="/">Volver al inicio</Link></p>} />
        </Routes>
      </main>
    </div>
  );
}
