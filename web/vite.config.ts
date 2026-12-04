import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Relative base: the site is served from /hq/ on GitHub Pages and from / locally, and a
// relative one works at both without the repository name being written down here.
export default defineConfig({
  base: './',
  plugins: [react()],
})
