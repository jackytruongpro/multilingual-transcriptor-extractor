import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleApiRequest } from './api/transcribe.js';

/** Convertit une requête Node en Request standard, sans limite de taille. */
function toWebRequest(req: IncomingMessage): Request {
  const host = req.headers.host ?? 'localhost:5173';
  const url = new URL(req.url ?? '/', `http://${host}`);
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (!value) continue;
    headers.set(key, Array.isArray(value) ? value.join(',') : value);
  }

  const init: RequestInit & { duplex?: string } = { method: req.method ?? 'GET', headers };
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    init.body = Readable.toWeb(req) as unknown as ReadableStream;
    init.duplex = 'half';
  }
  return new Request(url, init as RequestInit);
}

async function writeWebResponse(response: Response, res: ServerResponse) {
  res.statusCode = response.status;
  response.headers.forEach((value, key) => res.setHeader(key, value));
  if (!response.body) {
    res.end();
    return;
  }
  Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]).pipe(res);
}

export default defineConfig(({ mode }) => {
  const fileEnv = loadEnv(mode, process.cwd(), '');
  const env = { ...process.env, ...fileEnv } as Record<string, string | undefined>;

  return {
    server: { host: '127.0.0.1' },
    plugins: [
      react(),
      {
        name: 'audioscribe-api',
        configureServer(server) {
          server.middlewares.use(async (req, res, next) => {
            if (!req.url?.startsWith('/api/')) {
              next();
              return;
            }
            try {
              const response = await handleApiRequest(toWebRequest(req), env);
              await writeWebResponse(response, res);
            } catch (error) {
              console.error('[api]', error);
              res.statusCode = 500;
              res.setHeader('content-type', 'application/json; charset=utf-8');
              res.end(JSON.stringify({ error: 'Erreur interne du serveur de développement.' }));
            }
          });
        },
      },
    ],
  };
});
