import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { z } from 'zod';
import { type Cuenta, pedir } from '../api/cliente.ts';

const esquema = z.object({
  nombre: z.string().trim().min(1, 'Escribe tu nombre'),
  correo: z.email('Escribe un correo válido'),
  clave: z.string().min(10, 'La clave debe tener al menos 10 caracteres'),
});

export function Acceso({ aviso }: { aviso?: string }) {
  const [creando, setCreando] = useState(false);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const cliente = useQueryClient();

  const enviar = useMutation({
    mutationFn: (datos: Record<string, string>) =>
      creando ? pedir<Cuenta>('/auth/registro', 'POST', datos) : pedir<Cuenta>('/auth/entrar', 'POST', datos),
    onSuccess: (cuenta) => cliente.setQueryData(['cuenta'], cuenta),
  });

  function alEnviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    // Al entrar solo se exige que haya algo escrito: la regla de 10 caracteres es para crear la clave.
    const revisar = creando ? esquema : esquema.omit({ nombre: true }).extend({ clave: z.string().min(1, 'Escribe tu clave') });
    const r = revisar.safeParse(datos);
    if (!r.success) {
      setErrores(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    setErrores({});
    enviar.mutate(creando ? r.data : { correo: datos.correo, clave: datos.clave });
  }

  return (
    <section className="acceso">
      {aviso && <p className="aviso">{aviso}</p>}
      <div className="pestanas" role="group" aria-label="Elige una opción">
        <button type="button" aria-pressed={!creando} onClick={() => setCreando(false)}>Entrar</button>
        <button type="button" aria-pressed={creando} onClick={() => setCreando(true)}>Crear cuenta</button>
      </div>
      <form onSubmit={alEnviar} noValidate>
        {creando && <Campo nombre="nombre" etiqueta="Tu nombre" error={errores.nombre} autoComplete="name" />}
        <Campo nombre="correo" etiqueta="Correo" tipo="email" error={errores.correo} autoComplete="email" />
        <Campo
          nombre="clave"
          etiqueta="Clave"
          tipo="password"
          error={errores.clave}
          autoComplete={creando ? 'new-password' : 'current-password'}
        />
        {enviar.isError && <p role="alert" className="error">{enviar.error.message}</p>}
        <button type="submit" disabled={enviar.isPending}>
          {enviar.isPending ? 'Un momento…' : creando ? 'Crear mi cuenta' : 'Entrar'}
        </button>
      </form>
    </section>
  );
}

function Campo(props: { nombre: string; etiqueta: string; tipo?: string; error?: string; autoComplete?: string }) {
  const id = `campo-${props.nombre}`;
  return (
    <label htmlFor={id}>
      {props.etiqueta}
      <input
        id={id}
        name={props.nombre}
        type={props.tipo ?? 'text'}
        autoComplete={props.autoComplete}
        aria-invalid={Boolean(props.error)}
        aria-describedby={props.error ? `${id}-error` : undefined}
      />
      {props.error && <span id={`${id}-error`} className="error">{props.error}</span>}
    </label>
  );
}
