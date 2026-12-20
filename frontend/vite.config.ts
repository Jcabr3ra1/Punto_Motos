import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// La versión que ve la persona es la del programa instalado: se lee del mismo archivo que usa el instalador.
const { version } = JSON.parse(
  readFileSync(new URL('../desktop/src-tauri/tauri.conf.json', import.meta.url), 'utf8'),
) as { version: string }

// El backend solo acepta el origen http://localhost:5173 en desarrollo
// (ver docs/backend/API.md), por eso el puerto es fijo.
export default defineConfig({
  plugins: [react()],
  define: { __VERSION_DEL_PROGRAMA__: JSON.stringify(version) },
  server: { host: 'localhost', port: 5173, strictPort: true },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
  },
})
