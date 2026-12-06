import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'
import { copyFileSync, mkdirSync, existsSync } from 'fs'

// Copies the self-hosted PDF.js viewer files into public/pdfjs/
// at build time so they're served as static assets from Netlify.
// Files come from node_modules/pdfjs-dist which is already installed.
function copyPdfjsViewer() {
  return {
    name: 'copy-pdfjs-viewer',
    buildStart() {
      const dest = resolve(__dirname, 'public/pdfjs')
      mkdirSync(dest, { recursive: true })

      const nmPdfjs = resolve(__dirname, 'node_modules/pdfjs-dist')

      const files = [
        [resolve(nmPdfjs, 'build/pdf.min.mjs'),         'pdf.min.mjs'],
        [resolve(nmPdfjs, 'build/pdf.worker.min.mjs'),  'pdf.worker.min.mjs'],
      ]

      for (const [src, name] of files) {
        if (existsSync(src)) {
          copyFileSync(src, resolve(dest, name))
        } else {
          console.warn(`[vite] pdfjs file not found: ${src}`)
        }
      }

      console.log('[vite] pdfjs viewer files copied to public/pdfjs/')
    },
  }
}

// The website's code (pages/LandingPage.jsx) is a lazy chunk, so before
// this the browser fetched it only after index.js had downloaded and run:
// two trips in a row, and on a phone the page sat on a spinner. This adds
// a tiny script to index.html that, on website addresses only (never the
// portals), starts downloading that chunk at once, alongside index.js.
function preloadWebsiteChunk() {
  return {
    name: 'preload-website-chunk',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const isSite = c => c.type === 'chunk' && (c.moduleIds || Object.keys(c.modules || {})).some(id => id.endsWith('/pages/LandingPage.jsx'))
        const chunk = Object.values(ctx.bundle || {}).find(isSite)
        if (!chunk) { console.warn('[vite] preload-website-chunk: LandingPage chunk not found'); return html }
        const files = [chunk.fileName, ...(chunk.imports || [])].map(f => '/' + f)
        const script = '<script>(function(){var p=location.pathname;'
          + 'if(/^\\/(admin|admin-login|teacher|student|parent|login|portal|ops|dos|qa|accounts|sales|classroom|lab|reset-password|paused|ar)(\\/|$)/.test(p))return;'
          + JSON.stringify(files) + '.forEach(function(f){var l=document.createElement("link");l.rel="modulepreload";l.crossOrigin="";l.href=f;document.head.appendChild(l)})})()</script>'
        return html.replace('</head>', script + '\n</head>')
      },
    },
  }
}

export default defineConfig({
  plugins: [react(), copyPdfjsViewer(), preloadWebsiteChunk()],
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          axios:  ['axios'],
        },
      },
    },
  },
  server: {
    port: 5173,
    // The Virtual Lab imports the shared science engine from ../shared/lab
    // (the same code the backend uses to re-check submissions).
    fs: { allow: [resolve(__dirname, '..')] },
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
})
