import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  if (env.GEMINI_API_KEY) {
    process.env.GEMINI_API_KEY = env.GEMINI_API_KEY;
  }
  if (env.GROQ_API_KEY) {
    process.env.GROQ_API_KEY = env.GROQ_API_KEY;
  }
  if (env.RESEND_API_KEY) {
    process.env.RESEND_API_KEY = env.RESEND_API_KEY;
  }
  if (env.ALERT_FROM_EMAIL) {
    process.env.ALERT_FROM_EMAIL = env.ALERT_FROM_EMAIL;
  }
  if (env.GMAIL_USER) {
    process.env.GMAIL_USER = env.GMAIL_USER;
  }
  if (env.GMAIL_APP_PASSWORD) {
    process.env.GMAIL_APP_PASSWORD = env.GMAIL_APP_PASSWORD;
  }

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'api-dev-middleware',
        configureServer(server) {
          const mountHandler = (route: string, file: string) => {
            server.middlewares.use(route, async (req, res) => {
              if (req.method === 'OPTIONS') {
                res.statusCode = 200;
                res.end();
                return;
              }
              if (req.method !== 'POST') {
                res.statusCode = 405;
                res.end(JSON.stringify({ error: 'Method Not Allowed' }));
                return;
              }

              let body = '';
              req.on('data', (chunk) => { body += chunk; });
              req.on('end', async () => {
                try {
                  const { default: handler } = await server.ssrLoadModule(file);
                  const parsedBody = body ? JSON.parse(body) : {};
                  const mockReq = { method: req.method, body: parsedBody };
                  const mockRes = {
                    setHeader: (k: string, v: string) => res.setHeader(k, v),
                    status: (code: number) => {
                      res.statusCode = code;
                      return mockRes;
                    },
                    json: (data: any) => {
                      res.setHeader('Content-Type', 'application/json');
                      res.end(JSON.stringify(data));
                    },
                    end: () => res.end(),
                  };
                  await handler(mockReq, mockRes);
                } catch (err: any) {
                  console.error(`Vite dev API middleware error (${route}):`, err);
                  res.statusCode = 500;
                  res.end(JSON.stringify({ error: err.message || 'Dev API execution error' }));
                }
              });
            });
          };

          mountHandler('/api/gemini', '/api/gemini.ts');
          mountHandler('/api/send-alert', '/api/send-alert.ts');
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});
