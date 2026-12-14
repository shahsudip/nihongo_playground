import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import aiExamWorker from './cloudflare-worker/worker.js'

function localAiExamMiddleware(geminiApiKey, firebaseProjectId) {
  const registerRoute = (server, routePath) => {
    server.middlewares.use(routePath, async (req, res) => {
      if (req.method === 'OPTIONS') {
        res.statusCode = 204
        res.end()
        return
      }
      if (req.method !== 'POST') {
        res.statusCode = 405
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ error: 'Method not allowed' }))
        return
      }
      try {
        const chunks = []
        for await (const chunk of req) chunks.push(chunk)
        const rawBody = Buffer.concat(chunks).toString('utf8')
        const workerReq = new Request(`http://localhost:5173${routePath}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: req.headers.authorization || '',
            Origin: req.headers.origin || 'http://localhost:5173',
          },
          body: rawBody,
        })
        const workerRes = await aiExamWorker.fetch(workerReq, {
          GEMINI_API_KEY: geminiApiKey || process.env.GEMINI_API_KEY || '',
          FIREBASE_PROJECT_ID: firebaseProjectId,
        })
        res.statusCode = workerRes.status
        res.setHeader('Content-Type', 'application/json')
        res.end(await workerRes.text())
      } catch (err) {
        res.statusCode = 500
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ error: err?.message || 'Local AI proxy error' }))
      }
    })
  }

  return {
    name: 'local-ai-exam-proxy',
    configureServer(server) {
      registerRoute(server, '/api/generate-level-check')
      registerRoute(server, '/api/generate-card-visual')
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [
      react(),
      localAiExamMiddleware(env.GEMINI_API_KEY, env.FIREBASE_PROJECT_ID || 'study-planner-40bc8'),
    ],
    base: '/nihongo_playground/', // must match your repo name
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            'vendor-react': ['react', 'react-dom', 'react-router-dom'],
            'vendor-firebase': ['firebase/app', 'firebase/firestore', 'firebase/auth', 'firebase/analytics'],
          },
        },
      },
      chunkSizeWarningLimit: 1000,
    },
  }
})
