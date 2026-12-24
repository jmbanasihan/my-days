import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// base './' lets the built site work from any address or folder.
// strictPort: the journal is saved per address, so a different port would look empty.
export default defineConfig(({ mode }) => {
  if (loadEnv(mode, process.cwd()).VITE_SUPABASE_KEY?.startsWith('sb_secret_')) {
    throw new Error('.env has a SECRET Supabase key. Use the publishable key (sb_publishable_...) instead.')
  }
  return { base: './', plugins: [react(), tailwindcss()], build: { rolldownOptions: { input: ['index.html', 'privacy.html'] } }, server: { port: 5287, strictPort: true } }
})
