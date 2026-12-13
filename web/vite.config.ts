import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [tailwindcss(), tanstackStart({ spa: { enabled: true } }), viteReact()],
  server: {
    allowedHosts: [".ts.net"],
    proxy: {
      "/api": { target: process.env.API_ORIGIN || "http://127.0.0.1:8000", changeOrigin: true },
    },
  },
})

export default config
