import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({ base:'./', plugins:[react(),{
  name:'dev-react-refresh',apply:'serve',
  transformIndexHtml(html){return html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/,'')}
}], build:{chunkSizeWarningLimit:950} })
