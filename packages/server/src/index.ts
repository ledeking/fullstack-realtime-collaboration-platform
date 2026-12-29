import http from 'node:http';
import cors from 'cors';
import express from 'express';
import { APP_NAME } from '@demo/shared';
import { config } from './config.js';
import { apiRouter } from './http/routes.js';
import { createSocketServer } from './realtime/socket.js';
import { roomStore } from './store/RoomStore.js';

async function main(): Promise<void> {
  await roomStore.hydrate();

  const app = express();
  app.use(
    cors({
      origin: config.clientOrigin,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', apiRouter);

  app.get('/', (_req, res) => {
    res.json({
      name: APP_NAME,
      message: 'Realtime collaboration server',
      health: '/api/health',
    });
  });

  const server = http.createServer(app);
  createSocketServer(server);

  server.listen(config.port, () => {
    console.log(`${APP_NAME} server listening on http://localhost:${config.port}`);
  });

  const shutdown = async () => {
    console.log('Shutting down...');
    await roomStore.persistNow();
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error('Failed to start server', error);
  process.exit(1);
});
