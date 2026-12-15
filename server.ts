import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  handleContact,
  handleHealth,
  handlePublicConfig,
  handleStudioChat,
  handleStudioRun,
} from './server/handlers';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', async (req: Request, res: Response) => {
    await handleHealth(req, res);
  });

  app.get('/api/public-config', async (req: Request, res: Response) => {
    await handlePublicConfig(req, res);
  });

  app.post('/api/studio/run', async (req: Request, res: Response) => {
    await handleStudioRun(req, res);
  });

  app.post('/api/studio/chat', async (req: Request, res: Response) => {
    await handleStudioChat(req, res);
  });

  app.post('/api/contact', async (req: Request, res: Response) => {
    await handleContact(req, res);
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SHABIR AI WORLD server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
