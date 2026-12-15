import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Served under /documents/ on the main SME Financing domain (see README), so it shares
// the domain's storage and the /api/crm proxy with the main app.
export default defineConfig({
  base: '/documents/',
  plugins: [react()],
  build: { outDir: 'dist/documents', emptyOutDir: true },
});
