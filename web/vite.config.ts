import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // En desarrollo, /api se redirige a la API local; en Docker lo hace nginx. Así no se necesita CORS.
  server: { proxy: { '/api': 'http://localhost:3000' } },
});
