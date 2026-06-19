import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Application 100% locale : aucun backend, aucune donnée envoyée sur le réseau.
export default defineConfig({
  // Chemins relatifs : le site fonctionne aussi bien à la racine (Netlify) que
  // dans un sous-dossier (GitHub Pages : https://<user>.github.io/<dépôt>/).
  base: './',
  plugins: [react()],
  server: {
    port: 5173,
    open: true,
  },
})
