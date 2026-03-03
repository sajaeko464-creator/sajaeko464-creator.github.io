import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/', // Untuk GitHub Pages di root domain
  server: {
    port: 5173
  },
  optimizeDeps: {
    include: ['react-icons/bs']
  }
});
