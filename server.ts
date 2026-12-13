import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const FLASK_HOST = '127.0.0.1';
const FLASK_PORT = Number(process.env.FLASK_PORT || 5001);

let flaskProcess: ChildProcess | null = null;

function resolvePythonExecutable(): string {
  const candidates = [
    path.resolve(__dirname, '.venv', 'bin', 'python'),
    path.resolve(__dirname, '.venv', 'Scripts', 'python.exe'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return process.platform === 'win32' ? 'python' : 'python3';
}

function startFlaskBackend(): void {
  const pythonBin = resolvePythonExecutable();
  const appPath = path.resolve(__dirname, 'backend', 'app.py');

  if (!fs.existsSync(appPath)) {
    console.error(`[SafeSite] Flask entry not found at ${appPath}`);
    return;
  }

  flaskProcess = spawn(pythonBin, [appPath], {
    cwd: path.resolve(__dirname, 'backend'),
    env: {
      ...process.env,
      FLASK_PORT: String(FLASK_PORT),
      PYTHONUNBUFFERED: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  flaskProcess.stdout?.on('data', (chunk: Buffer) => {
    const text = chunk.toString().trim();
    if (text) console.log(`[Flask] ${text}`);
  });

  flaskProcess.stderr?.on('data', (chunk: Buffer) => {
    const text = chunk.toString().trim();
    if (text) console.error(`[Flask] ${text}`);
  });

  flaskProcess.on('exit', (code, signal) => {
    console.warn(`[SafeSite] Flask process exited (code=${code}, signal=${signal})`);
    flaskProcess = null;
  });
}

function proxyToFlask(req: express.Request, res: express.Response): void {
  const targetPath = req.originalUrl;
  const headers: http.OutgoingHttpHeaders = { ...req.headers };
  headers.host = `${FLASK_HOST}:${FLASK_PORT}`;

  const proxyReq = http.request(
    {
      hostname: FLASK_HOST,
      port: FLASK_PORT,
      path: targetPath,
      method: req.method,
      headers,
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
      proxyRes.pipe(res, { end: true });
    }
  );

  proxyReq.on('error', (err) => {
    if (!res.headersSent) {
      res.status(503).json({
        error: 'Python Flask YOLOv11 backend is starting or unavailable. Please retry in a moment.',
        details: err.message,
      });
    }
  });

  req.pipe(proxyReq, { end: true });
}

async function createServer(): Promise<void> {
  startFlaskBackend();

  const app = express();

  // Stream all /api/* requests directly to the Flask backend (handles multipart uploads & video range requests)
  app.use('/api', (req, res) => {
    proxyToFlask(req, res);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[SafeSite AI] Server listening on http://0.0.0.0:${PORT}`);
  });

  const shutdown = () => {
    if (flaskProcess) {
      flaskProcess.kill('SIGTERM');
    }
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

createServer().catch((err) => {
  console.error('[SafeSite AI] Failed to start server:', err);
  process.exit(1);
});
