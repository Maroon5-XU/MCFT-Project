import { bootstrap } from './bootstrap';

const { config, logger, db, app } = bootstrap();

const server = app.listen(config.API_PORT, () => {
  logger.info({ port: config.API_PORT }, 'API listening');
});

function shutdown(signal: NodeJS.Signals): void {
  logger.info({ signal }, 'Shutting down');
  server.close((err) => {
    void db.destroy().finally(() => {
      if (err) {
        logger.error({ err }, 'Error during shutdown');
        process.exit(1);
      }
      process.exit(0);
    });
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
