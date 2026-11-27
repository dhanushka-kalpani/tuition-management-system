import 'dotenv/config';
import http from 'node:http';
import { createApp } from './app';
import { loadConfig } from './config/env';
import { createContainer } from './container';
import { startJobScheduler } from './jobs/scheduler';
import { attachSocketServer } from './realtime/socket-server';

/** Process entry point: wires config → container → HTTP + Socket.IO → background jobs. */
async function main(): Promise<void> {
  const config = loadConfig();
  const container = createContainer(config);
  const { logger } = container;

  await container.storage.initialize().catch((error: Error) => {
    // Keep serving (e.g. so the teacher can sign in and connect Drive) but make the problem visible.
    logger.error('Storage initialisation failed', { error: error.message });
  });

  const server = http.createServer(createApp(container));
  const io = attachSocketServer(server, config, container.modules.auth.service, container.modules.messaging.service, container.realtime, logger);
  const stopJobs = config.jobs.enabled ? startJobScheduler(container) : () => {};

  server.listen(config.port, () => {
    logger.info(`API listening on http://localhost:${config.port}`, { env: config.env, storage: config.storage.driver });
  });

  const shutdown = (signal: string) => {
    logger.info(`${signal} received, shutting down`);
    stopJobs();
    io.close();
    server.close(async () => {
      await container.events.drain();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
