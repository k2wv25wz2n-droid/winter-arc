import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const version = new Date().toISOString()

export default defineConfig({
  plugins: [react(), {
    name: 'winter-arc-version',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version }) })
    },
  }],
  base: '/winter-arc/',
  define: { __APP_VERSION__: JSON.stringify(version) },
})
