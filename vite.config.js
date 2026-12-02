import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // Split heavy third-party libraries into their own cacheable chunks so
    // the browser can download them in parallel and reuse them across deploys.
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (
            id.includes('recharts') ||
            id.includes('victory-vendor') ||
            id.includes('/d3-')
          ) {
            return 'charts'
          }
          if (id.includes('framer-motion')) return 'motion'
          if (id.includes('@supabase')) return 'supabase'
          return undefined
        },
      },
    },
  },
})