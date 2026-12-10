import { createApp } from './app';
import { loadConfig } from './config';
import { loadLocalEnvFile } from './env';
import { createLogger } from './logger';

loadLocalEnvFile();
const config = loadConfig();
const logger = createLogger(config);
const app = createApp(config, logger);

const server = app.listen(config.API_PORT, () => {
  logger.info({ port: config.API_PORT }, 'API listening');
});

function shutdown(signal: NodeJS.Signals): void {
  logger.info({ signal }, 'Shutting down');
  server.close((err) => {
    if (err) {
      logger.error({ err }, 'Error during shutdown');
      process.exit(1);
    }
    process.exit(0);
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
